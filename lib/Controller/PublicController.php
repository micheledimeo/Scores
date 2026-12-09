<?php
/**
 * SPDX-FileCopyrightText: 2025 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
declare(strict_types=1);

namespace OCA\Scores\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Services\IInitialState;
use OCP\Files\File;
use OCP\IRequest;
use OCP\Share\Exceptions\ShareNotFound;
use OCP\Share\IManager as ShareManager;
use OCP\Util;
use Psr\Log\LoggerInterface;

class PublicController extends Controller {
	/** Formats that can be rendered in a public share (no client-side MuseScore conversion here) */
	// MuseScore 1–3 and Guitar Pro files are converted in the visitor's browser (MuseScore 4 needs a login)
	private const SUPPORTED_EXTENSIONS = ['mxml', 'xml', 'musicxml', 'mxl', 'mscz', 'mscx', 'gp', 'gp3', 'gp4', 'gp5', 'gtp', 'ptb'];

	/** Security: prevent memory exhaustion from large files */
	private const MAX_FILE_SIZE = 50 * 1024 * 1024;

	public function __construct(
		string $appName,
		IRequest $request,
		private ShareManager $shareManager,
		private IInitialState $initialState,
		private LoggerInterface $logger,
	) {
		parent::__construct($appName, $request);
	}

	#[PublicPage]
	#[NoCSRFRequired]
	public function showShare(string $token): TemplateResponse {
		try {
			$share = $this->shareManager->getShareByToken($token);

			if ($share->getPassword() !== null) {
				// TODO: password protected shares are not supported yet
				return new TemplateResponse('core', '403', [], 'guest');
			}

			$node = $share->getNode();

			if (!($node instanceof File)) {
				return new TemplateResponse('core', '404', [], 'guest');
			}

			$extension = strtolower(pathinfo($node->getName(), PATHINFO_EXTENSION));
			if (!in_array($extension, self::SUPPORTED_EXTENSIONS, true)) {
				return new TemplateResponse('core', '404', [], 'guest');
			}

			if ($node->getSize() > self::MAX_FILE_SIZE) {
				return new TemplateResponse('core', '403', [], 'guest');
			}

			// CRITICAL: Load init-app.js FIRST to set appName before @nextcloud/vue loads
			Util::addScript($this->appName, 'init-app');
			Util::addScript($this->appName, 'mxml-scores-main');
			Util::addStyle($this->appName, 'main');

			$this->initialState->provideInitialState('publicShare', [
				'fileName' => $node->getName(),
				'fileContent' => base64_encode($node->getContent()),
				'isPublicShare' => true,
				'token' => $token,
			]);

			$response = new TemplateResponse($this->appName, 'public', [], 'guest');

			// Custom Content Security Policy for audio playback
			$csp = new ContentSecurityPolicy();
			$csp->addAllowedConnectDomain('https://gleitz.github.io');
			$csp->addAllowedMediaDomain('https://gleitz.github.io');
			$csp->addAllowedMediaDomain('blob:');
			$csp->addAllowedScriptDomain("'unsafe-eval'"); // Required for OSMD and webmscore
			// MuseScore and Guitar Pro conversion: webmscore from jsdelivr, in blob: workers
			$csp->addAllowedConnectDomain('https://cdn.jsdelivr.net');
			$csp->addAllowedWorkerSrcDomain("'self'");
			$csp->addAllowedWorkerSrcDomain('blob:');

			$response->setContentSecurityPolicy($csp);

			return $response;
		} catch (ShareNotFound $e) {
			return new TemplateResponse('core', '404', [], 'guest');
		} catch (\Exception $e) {
			$this->logger->error('Error in showShare: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new TemplateResponse('core', '500', [], 'guest');
		}
	}
}
