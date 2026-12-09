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
use OCP\Constants;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\Share\IManager as ShareManager;
use OCP\Share\IShare;
use OCA\Scores\Service\MuseScoreService;
use Psr\Log\LoggerInterface;

class ApiController extends Controller {
	/**
	 * Supported extensions (MuseScore files are converted client-side via webmscore)
	 */
	private const SUPPORTED_EXTENSIONS = ['mxml', 'xml', 'musicxml', 'mxl', 'mscz', 'mscx', 'gp', 'gp3', 'gp4', 'gp5', 'gtp', 'ptb'];

	public function __construct(
		string $appName,
		IRequest $request,
		private IRootFolder $rootFolder,
		private IAppConfig $appConfig,
		private IConfig $config,
		private ShareManager $shareManager,
		private IURLGenerator $urlGenerator,
		private LoggerInterface $logger,
		private MuseScoreService $museScore,
		private ?string $userId,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	public function getFile(int $fileId): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}

		if ($fileId <= 0) {
			return new DataResponse(['error' => 'Invalid file ID'], Http::STATUS_BAD_REQUEST);
		}

		try {
			$userFolder = $this->rootFolder->getUserFolder($this->userId);
			$file = $userFolder->getFirstNodeById($fileId);

			if ($file === null) {
				return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
			}

			if (!($file instanceof File)) {
				return new DataResponse(['error' => 'Not a file'], Http::STATUS_BAD_REQUEST);
			}

			return new DataResponse([
				'content' => base64_encode($file->getContent()),
				'mimeType' => $file->getMimeType(),
				'name' => $file->getName(),
				'size' => $file->getSize(),
			]);
		} catch (NotFoundException $e) {
			return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
		} catch (\Exception $e) {
			$this->logger->error('Error in getFile: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new DataResponse(['error' => 'Failed to retrieve file'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/**
	 * MuseScore file converted to MusicXML on the server (files saved with MuseScore 4, which the
	 * browser converter cannot read). Only with a MuseScore program configured by the admin.
	 */
	#[NoAdminRequired]
	public function convertMuseScore(int $fileId): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		if (!$this->museScore->isAvailable()) {
			return new DataResponse(['error' => 'converter_unavailable'], Http::STATUS_NOT_IMPLEMENTED);
		}
		try {
			$file = $this->rootFolder->getUserFolder($this->userId)->getFirstNodeById($fileId);
			if (!($file instanceof File)) {
				return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
			}
			return new DataResponse(['content' => $this->museScore->convert($file)]);
		} catch (NotFoundException $e) {
			return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
		} catch (\RuntimeException $e) {
			return new DataResponse(['error' => $e->getMessage()], Http::STATUS_UNPROCESSABLE_ENTITY);
		} catch (\Exception $e) {
			$this->logger->error('Error in convertMuseScore: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new DataResponse(['error' => 'conversion_failed'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/** MusicXML converted earlier in this user's browser for this file, if any */
	#[NoAdminRequired]
	public function getCachedConversion(int $fileId, string $v = ''): DataResponse {
		$file = $this->userFile($fileId);
		if ($file === null) {
			return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
		}
		$xml = $this->museScore->getBrowserConversion($this->userId, $file, $v);
		if ($xml === null) {
			return new DataResponse(['error' => 'not_cached'], Http::STATUS_NOT_FOUND);
		}
		return new DataResponse(['content' => $xml]);
	}

	/** Keep the MusicXML the browser converted, for the next opening */
	#[NoAdminRequired]
	public function putCachedConversion(int $fileId, string $v = '', string $content = ''): DataResponse {
		$file = $this->userFile($fileId);
		if ($file === null) {
			return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
		}
		try {
			$this->museScore->putBrowserConversion($this->userId, $file, $v, $content);
			return new DataResponse(['ok' => true]);
		} catch (\InvalidArgumentException $e) {
			return new DataResponse(['error' => $e->getMessage()], Http::STATUS_BAD_REQUEST);
		} catch (\Throwable $e) {
			$this->logger->warning('Scores: could not cache a conversion', ['exception' => $e]);
			return new DataResponse(['error' => 'cache_failed'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/** A file of the current user (also shared with them), or null */
	private function userFile(int $fileId): ?File {
		if ($this->userId === null || $fileId <= 0) {
			return null;
		}
		try {
			$file = $this->rootFolder->getUserFolder($this->userId)->getFirstNodeById($fileId);
			return $file instanceof File ? $file : null;
		} catch (\Throwable $e) {
			return null;
		}
	}

	#[NoAdminRequired]
	public function listFiles(): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}

		try {
			$userFolder = $this->rootFolder->getUserFolder($this->userId);

			// Configured scores folder paths (JSON array; legacy: comma-separated string)
			$scoresFolderConfig = $this->appConfig->getValueString($this->appName, 'scores_folders', '');

			$allFolders = [];
			$allFiles = [];

			$configuredPaths = [];
			if (!empty($scoresFolderConfig)) {
				$decoded = json_decode($scoresFolderConfig, true);
				if (is_array($decoded)) {
					$configuredPaths = $decoded;
				} else {
					$configuredPaths = array_map('trim', explode(',', $scoresFolderConfig));
				}
			}

			if (!empty($configuredPaths)) {
				foreach ($configuredPaths as $scoresFolder) {
					if (empty($scoresFolder)) {
						continue;
					}

					try {
						$targetFolder = $userFolder->get($scoresFolder);
						if (!($targetFolder instanceof Folder)) {
							$this->logger->warning('Configured path is not a folder: ' . $scoresFolder, ['app' => $this->appName]);
							continue;
						}

						$structure = $this->buildFolderStructure($targetFolder, self::SUPPORTED_EXTENSIONS);
						$allFolders = array_merge($allFolders, $structure['folders']);
						$allFiles = array_merge($allFiles, $structure['files']);
					} catch (NotFoundException $e) {
						$this->logger->warning('Configured scores folder not found: ' . $scoresFolder, ['app' => $this->appName]);
						continue;
					}
				}
			} else {
				// No specific folder configured: scan the user's root folder
				$structure = $this->buildFolderStructure($userFolder, self::SUPPORTED_EXTENSIONS);
				$allFolders = $structure['folders'];
				$allFiles = $structure['files'];
			}

			return new DataResponse([
				'folders' => $allFolders,
				'files' => $allFiles,
			]);
		} catch (\Exception $e) {
			$this->logger->error('Error in listFiles: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new DataResponse(['error' => 'Failed to list files'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}

	/**
	 * Build the (flat) folder structure for the file listing.
	 *
	 * - Folders containing more than one score are shown as folders
	 * - Folders containing exactly one score show the score directly
	 * - Folders without scores are ignored
	 *
	 * @param string[] $extensions
	 * @return array{folders: array, files: array}
	 */
	private function buildFolderStructure(Folder $folder, array $extensions): array {
		$folders = [];
		$files = [];

		foreach ($folder->getDirectoryListing() as $node) {
			if ($node instanceof Folder) {
				$allFiles = $this->collectAllFilesRecursively($node, $extensions, $node->getName());

				if (count($allFiles) > 1) {
					$folders[] = [
						'id' => $node->getId(),
						'name' => $node->getName(),
						'path' => '/' . $node->getName(),
						'type' => 'folder',
						'files' => $allFiles,
						'folders' => [],
					];
				} elseif (count($allFiles) === 1) {
					$files[] = $allFiles[0];
				}
			} elseif ($node instanceof File) {
				if ($this->hasSupportedExtension($node->getName(), $extensions)) {
					$files[] = $this->describeFile($node, '/' . $node->getName());
				}
			}
		}

		return [
			'folders' => $folders,
			'files' => $files,
		];
	}

	/**
	 * Recursively collect all music files in a folder and its subfolders.
	 *
	 * @param string[] $extensions
	 */
	private function collectAllFilesRecursively(Folder $folder, array $extensions, string $basePath = ''): array {
		$allFiles = [];

		foreach ($folder->getDirectoryListing() as $node) {
			if ($node instanceof Folder) {
				$subFiles = $this->collectAllFilesRecursively($node, $extensions, $basePath . '/' . $node->getName());
				$allFiles = array_merge($allFiles, $subFiles);
			} elseif ($node instanceof File) {
				if ($this->hasSupportedExtension($node->getName(), $extensions)) {
					$allFiles[] = $this->describeFile($node, $basePath . '/' . $node->getName());
				}
			}
		}

		return $allFiles;
	}

	private function hasSupportedExtension(string $name, array $extensions): bool {
		$extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
		return in_array($extension, $extensions, true);
	}

	private function describeFile(File $file, string $path): array {
		return [
			'id' => $file->getId(),
			'name' => $file->getName(),
			'path' => $path,
			'size' => $file->getSize(),
			'mimeType' => $file->getMimeType(),
			'modifiedTime' => $file->getMTime(),
			'type' => 'file',
		];
	}


	#[NoAdminRequired]
	public function getFavorites(): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		$raw = $this->config->getUserValue($this->userId, $this->appName, 'favorites', '[]');
		$ids = json_decode($raw, true);
		if (!is_array($ids)) {
			$ids = [];
		}
		$ids = array_values(array_filter(array_map('intval', $ids), fn ($i) => $i > 0));
		return new DataResponse(['favorites' => $ids]);
	}

	#[NoAdminRequired]
	public function setFavorites(?array $favorites = null): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}
		$ids = [];
		foreach (($favorites ?? []) as $id) {
			$id = (int)$id;
			if ($id > 0 && !in_array($id, $ids, true)) {
				$ids[] = $id;
			}
		}
		$this->config->setUserValue($this->userId, $this->appName, 'favorites', json_encode($ids));
		return new DataResponse(['favorites' => $ids]);
	}

	#[NoAdminRequired]
	public function createShare(int $fileId): DataResponse {
		if ($this->userId === null) {
			return new DataResponse(['error' => 'User not logged in'], Http::STATUS_UNAUTHORIZED);
		}

		if ($fileId <= 0) {
			return new DataResponse(['error' => 'Invalid file ID'], Http::STATUS_BAD_REQUEST);
		}

		try {
			$userFolder = $this->rootFolder->getUserFolder($this->userId);
			$file = $userFolder->getFirstNodeById($fileId);

			if ($file === null) {
				return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
			}

			if (!($file instanceof File)) {
				return new DataResponse(['error' => 'Not a file'], Http::STATUS_BAD_REQUEST);
			}

			// Reuse an existing public link share if there is one
			$existingShares = $this->shareManager->getSharesBy($this->userId, IShare::TYPE_LINK, $file, false, -1, 0);

			if (count($existingShares) > 0) {
				$token = $existingShares[0]->getToken();
			} else {
				$share = $this->shareManager->newShare();
				$share->setNode($file);
				$share->setShareType(IShare::TYPE_LINK);
				$share->setSharedBy($this->userId);
				$share->setPermissions(Constants::PERMISSION_READ);

				$share = $this->shareManager->createShare($share);
				$token = $share->getToken();
			}

			$publicUrl = $this->urlGenerator->linkToRouteAbsolute($this->appName . '.public.showShare', ['token' => $token]);

			return new DataResponse([
				'token' => $token,
				'url' => $publicUrl,
			]);
		} catch (NotFoundException $e) {
			return new DataResponse(['error' => 'File not found'], Http::STATUS_NOT_FOUND);
		} catch (\Exception $e) {
			$this->logger->error('Error in createShare: ' . $e->getMessage(), ['app' => $this->appName, 'exception' => $e]);
			return new DataResponse(['error' => 'Failed to create share'], Http::STATUS_INTERNAL_SERVER_ERROR);
		}
	}
}
