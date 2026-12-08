<?php
/**
 * SPDX-FileCopyrightText: 2026 Michele <michele@ottoniascoppio.org>
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
declare(strict_types=1);

namespace OCA\Scores\Service;

use OCP\Files\AppData\IAppDataFactory;
use OCP\Files\File;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\ITempManager;
use Psr\Log\LoggerInterface;

/**
 * Server-side MuseScore → MusicXML conversion.
 *
 * The browser converter (webmscore) is based on MuseScore 3 and cannot read files saved with
 * MuseScore 4. When the administrator has installed MuseScore on the server, those files are
 * converted here with its command line (`mscore -o out.musicxml in.mscz`).
 *
 * The program is the one the administrator configured, never a path coming from the request:
 *   occ config:app:set scores musescore_path --value=/usr/local/bin/mscore
 * (the system value 'musescore_path' in config.php is read as a fallback).
 *
 * Results are cached in the app data folder, keyed by the hash of the file's content.
 */
class MuseScoreService {
	private const TIMEOUT_SECONDS = 90;
	private const MAX_INPUT_BYTES = 50 * 1024 * 1024;

	private IAppData $appData;

	public function __construct(
		IAppDataFactory $appDataFactory,
		private IAppConfig $appConfig,
		private IConfig $config,
		private ITempManager $tempManager,
		private LoggerInterface $logger,
	) {
		$this->appData = $appDataFactory->get('scores');
	}

	/** Path of the configured MuseScore program, or null when none is usable */
	public function getBinary(): ?string {
		$path = trim($this->appConfig->getValueString('scores', 'musescore_path', ''));
		if ($path === '') {
			$path = trim($this->config->getSystemValueString('musescore_path', ''));
		}
		if ($path === '' || $path[0] !== '/' || !is_file($path) || !is_executable($path)) {
			return null;
		}
		return $path;
	}

	public function isAvailable(): bool {
		return $this->getBinary() !== null;
	}

	/**
	 * Convert a MuseScore file to MusicXML.
	 *
	 * @throws \RuntimeException converter_unavailable | not_musescore | too_large | conversion_failed
	 */
	public function convert(File $file): string {
		$binary = $this->getBinary();
		if ($binary === null) {
			throw new \RuntimeException('converter_unavailable');
		}

		$extension = strtolower(pathinfo($file->getName(), PATHINFO_EXTENSION));
		if (!in_array($extension, ['mscz', 'mscx'], true)) {
			throw new \RuntimeException('not_musescore');
		}
		if ($file->getSize() > self::MAX_INPUT_BYTES) {
			throw new \RuntimeException('too_large');
		}

		$content = $file->getContent();
		$key = hash('sha256', $content) . '.musicxml';

		// converted before: same content, same result
		try {
			return $this->getCacheFolder()->getFile($key)->getContent();
		} catch (NotFoundException $e) {
			// not converted yet
		}

		$xml = $this->run($binary, $content, $extension);

		try {
			$this->getCacheFolder()->newFile($key, $xml);
		} catch (\Throwable $e) {
			$this->logger->warning('Scores: could not cache a converted MuseScore file', ['exception' => $e]);
		}
		return $xml;
	}

	private function getCacheFolder(): ISimpleFolder {
		try {
			return $this->appData->getFolder('musescore');
		} catch (NotFoundException $e) {
			return $this->appData->newFolder('musescore');
		}
	}

	private function run(string $binary, string $content, string $extension): string {
		$dir = $this->tempManager->getTemporaryFolder();
		if ($dir === false) {
			throw new \RuntimeException('conversion_failed');
		}
		$dir = rtrim($dir, '/');
		$input = $dir . '/score.' . $extension;
		$output = $dir . '/score.musicxml';
		file_put_contents($input, $content);

		// the command is an argument list: no shell, nothing from the request is interpreted
		$command = [$binary, '-o', $output, $input];
		$env = [
			'HOME' => $dir,
			'TMPDIR' => sys_get_temp_dir(),
			'PATH' => getenv('PATH') ?: '/usr/local/bin:/usr/bin:/bin',
			'LANG' => 'C.UTF-8',
		];
		$pipes = [];
		$process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $dir, $env);
		if (!is_resource($process)) {
			throw new \RuntimeException('conversion_failed');
		}
		fclose($pipes[0]);
		stream_set_blocking($pipes[1], false);
		stream_set_blocking($pipes[2], false);

		$log = '';
		$started = microtime(true);
		$exitCode = -1;
		while (true) {
			$log .= (string)stream_get_contents($pipes[1]) . (string)stream_get_contents($pipes[2]);
			$status = proc_get_status($process);
			if (!$status['running']) {
				$exitCode = $status['exitcode'];
				break;
			}
			if (microtime(true) - $started > self::TIMEOUT_SECONDS) {
				proc_terminate($process, 9);
				$this->logger->warning('Scores: MuseScore conversion timed out');
				break;
			}
			usleep(100000);
		}
		$log .= (string)stream_get_contents($pipes[1]) . (string)stream_get_contents($pipes[2]);
		fclose($pipes[1]);
		fclose($pipes[2]);
		proc_close($process);

		$xml = is_file($output) ? (string)file_get_contents($output) : '';
		if ($xml === '' || !str_contains(substr($xml, 0, 2000), 'score-partwise')) {
			$this->logger->warning('Scores: MuseScore conversion failed', [
				'exitCode' => $exitCode,
				'output' => substr($log, -2000),
			]);
			throw new \RuntimeException('conversion_failed');
		}
		return $xml;
	}
}
