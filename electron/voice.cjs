const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function checkBinary(cmd, args = ['--help']) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 3000 }, (err) => {
      if (err && err.code === 'ENOENT') {
        resolve(false);
      } else {
        resolve(true);
      }
    });
  });
}

async function detectVoiceEngine(config = {}) {
  const customBin = (config.whisperBinaryPath || '').trim();
  const modelPath = (config.whisperModelPath || '').trim();
  const hasModel = modelPath ? fs.existsSync(modelPath) : false;

  const candidates = [];
  if (customBin) candidates.push({ id: 'whisper.cpp', bin: customBin });
  candidates.push(
    { id: 'whisper.cpp', bin: 'whisper-cli' },
    { id: 'whisper.cpp', bin: 'whisper-cpp' },
    { id: 'whisper-python', bin: 'whisper' }
  );

  for (const c of candidates) {
    const exists = path.isAbsolute(c.bin) ? fs.existsSync(c.bin) : await checkBinary(c.bin);
    if (exists) {
      return {
        available: c.id === 'whisper-python' ? true : hasModel,
        engine: c.id,
        binary: c.bin,
        modelPath: modelPath || null,
        hasModel: c.id === 'whisper-python' ? true : hasModel,
        message:
          c.id === 'whisper-python' || hasModel
            ? `Ready (${c.id} detected locally — 100% offline)`
            : `Found ${c.bin}, now set your local GGML model path (e.g. ggml-base.en.bin) in Settings.`,
      };
    }
  }

  return {
    available: false,
    engine: 'none',
    binary: null,
    modelPath: modelPath || null,
    hasModel,
    message:
      'No local Whisper binary detected. Use OS dictation (Win+H / macOS Dictation) or install whisper.cpp for offline microphone transcription.',
  };
}

function runCommand(bin, args, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message));
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

async function transcribeWavLocally(wavBytes, config = {}, tempDir) {
  const status = await detectVoiceEngine(config);
  if (!status.available) {
    return { ok: false, error: status.message, engine: status.engine };
  }

  const jobId = crypto.randomBytes(6).toString('hex');
  const wavPath = path.join(tempDir, `paisaledger-${jobId}.wav`);
  const outPrefix = path.join(tempDir, `paisaledger-${jobId}`);
  const txtPath = `${outPrefix}.txt`;

  try {
    fs.writeFileSync(wavPath, Buffer.from(wavBytes));
    let transcript = '';

    if (status.engine === 'whisper.cpp') {
      const args = [
        '-m', status.modelPath,
        '-f', wavPath,
        '-nt',
        '-l', config.language || 'en',
        '-otxt',
        '-of', outPrefix,
      ];
      const res = await runCommand(status.binary, args);
      if (fs.existsSync(txtPath)) {
        transcript = fs.readFileSync(txtPath, 'utf8').trim();
      } else {
        transcript = res.stdout.trim();
      }
    } else if (status.engine === 'whisper-python') {
      const args = [
        wavPath,
        '--model', config.pythonWhisperModel || 'base',
        '--language', config.language || 'en',
        '--output_format', 'txt',
        '--output_dir', tempDir,
      ];
      await runCommand(status.binary, args, 90000);
      if (fs.existsSync(txtPath)) {
        transcript = fs.readFileSync(txtPath, 'utf8').trim();
      }
    }

    return { ok: true, transcript, engine: status.engine };
  } catch (err) {
    return { ok: false, error: String(err.message || err), engine: status.engine };
  } finally {
    try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch (_) {}
    try { if (fs.existsSync(txtPath)) fs.unlinkSync(txtPath); } catch (_) {}
  }
}

module.exports = { detectVoiceEngine, transcribeWavLocally };
