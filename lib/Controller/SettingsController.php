<?php
/**
 * SPDX-FileCopyrightText: 2025 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
declare(strict_types=1);

namespace OCA\Scores\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\IAppConfig;
use OCP\IGroupManager;
use OCP\IRequest;
use Psr\Log\LoggerInterface;

/**
 * Admin settings for the Scores app.
 *
 * The endpoints are reachable by every logged-in user (#[NoAdminRequired]) so that
 * the frontend can ask whether the current user is an admin; every write/browse
 * operation still checks admin privileges explicitly.
 */
class SettingsController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private IAppConfig $appConfig,
		private IGroupManager $groupManager,
		private IRootFolder $rootFolder,
		private LoggerInterface $logger,
		private ?string $userId,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function isAdmin(): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['isAdmin' => false], Http::STATUS_UNAUTHORIZED);
		}

		return new DataResponse(['isAdmin' => $this->groupManager->isAdmin($this->userId)]);
	}

	#[NoAdminRequired]
	public function getScoresFolder(): DataResponse {
		if ($error = $this->checkAdmin()) {
			return $error;
		}

		// Current format: JSON array of folder paths
		$folderPathsJson = $this->appConfig->getValueString($this->appName, 'scores_folders', '');
		if (!empty($folderPathsJson)) {
			$folderPaths = json_decode($folderPathsJson, true);
			if (is_array($folderPaths)) {
				return new DataResponse(['folderPaths' => $folderPaths]);
			}
		}

		// Legacy format: single folder path
		$folderPath = $this->appConfig->getValueString($this->appName, 'scores_folder', '');
		if (!empty($folderPath)) {
			return new DataResponse(['folderPath' => $folderPath]);
		}

		return new DataResponse(['folderPaths' => []]);
	}

	#[NoAdminRequired]
	public function setScoresFolder(?array $folderPaths = null): DataResponse {
		if ($error = $this->checkAdmin()) {
			return $error;
		}

		$folderPaths ??= [];
		$validatedPaths = [];

		try {
			$userFolder = $this->rootFolder->getUserFolder($this->userId);
		} catch (\Exception $e) {
			return new DataResponse(['error' => 'Cannot access user folder'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}

		foreach ($folderPaths as $path) {
			if (!is_string($path)) {
				return new DataResponse(['error' => 'Invalid path'], Http::STATUS_BAD_REQUEST);
			}

			$path = trim($path, '/');

			// Security: prevent path traversal
			if (str_contains($path, '..') || str_contains($path, '\\')) {
				return new DataResponse(['error' => 'Invalid path: path traversal not allowed in: ' . $path], Http::STATUS_BAD_REQUEST);
			}

			// Empty path means the user's root folder, which is valid
			if ($path !== '') {
				try {
					$targetFolder = $userFolder->get($path);
					if (!($targetFolder instanceof Folder)) {
						return new DataResponse(['error' => 'Path is not a folder: ' . $path], Http::STATUS_BAD_REQUEST);
					}
				} catch (NotFoundException $e) {
					return new DataResponse(['error' => 'Folder not found: ' . $path], Http::STATUS_NOT_FOUND);
				}
			}

			$validatedPaths[] = $path;
		}

		$this->appConfig->setValueString($this->appName, 'scores_folders', json_encode($validatedPaths));

		return new DataResponse(['success' => true, 'folderPaths' => $validatedPaths]);
	}

	#[NoAdminRequired]
	public function browseFolders(string $path = ''): DataResponse {
		if ($error = $this->checkAdmin()) {
			return $error;
		}

		// Security: prevent path traversal
		if (str_contains($path, '..') || str_contains($path, '\\')) {
			return new DataResponse(['error' => 'Invalid path: path traversal not allowed'], Http::STATUS_BAD_REQUEST);
		}

		try {
			$userFolder = $this->rootFolder->getUserFolder($this->userId);

			$targetFolder = $userFolder;
			if ($path !== '') {
				$targetFolder = $userFolder->get($path);
				if (!($targetFolder instanceof Folder)) {
					return new DataResponse(['error' => 'Not a folder'], Http::STATUS_BAD_REQUEST);
				}
			}

			$folders = [];
			foreach ($targetFolder->getDirectoryListing() as $node) {
				if ($node instanceof Folder) {
					$folders[] = [
						'id' => $node->getId(),
						'name' => $node->getName(),
						'path' => $path === '' ? $node->getName() : $path . '/' . $node->getName(),
					];
				}
			}

			usort($folders, static fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));

			return new DataResponse([
				'folders' => $folders,
				'currentPath' => $path,
			]);
		} catch (NotFoundException $e) {
			return new DataResponse(['error' => 'Folder not found'], Http::STATUS_NOT_FOUND);
		} catch (\Exception $e) {
			$this->logger->error('Error in browseFolders: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new DataResponse(['error' => 'Failed to browse folders'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/**
	 * @return DataResponse|null Error response when the user is not a logged-in admin
	 */
	private function checkAdmin(): ?DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		if (!$this->groupManager->isAdmin($this->userId)) {
			return new DataResponse(['error' => 'Admin access required'], Http::STATUS_FORBIDDEN);
		}
		return null;
	}
}
