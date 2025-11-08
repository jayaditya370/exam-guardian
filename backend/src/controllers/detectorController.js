const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// POST /api/detector/verify
exports.verifyFrame = async (req, res) => {
  try {
    const { frame } = req.body;
    if (!frame) {
      return res.status(400).json({ success: false, message: 'No frame provided' });
    }

    // frame is expected as data URL (data:image/jpeg;base64,...)
    const matches = frame.match(/^data:(image\/(png|jpeg|jpg));base64,(.+)$/);
    if (!matches) {
      return res.status(400).json({ success: false, message: 'Invalid frame format' });
    }

    const b64 = matches[3];
    const buffer = Buffer.from(b64, 'base64');

    const tmpFile = path.join('/tmp', `verify_${Date.now()}.jpg`);
    fs.writeFileSync(tmpFile, buffer);

    const pyScript = path.join(__dirname, '..', '..', 'detector-model', 'detect_image.py');

    execFile('python3', [pyScript, tmpFile], { maxBuffer: 1024 * 1024 * 50, cwd: path.join(__dirname, '..', '..', 'detector-model') }, (err, stdout, stderr) => {
      // cleanup
      try { fs.unlinkSync(tmpFile); } catch (e) {}
      if (err) {
        console.error('Python detector error:', err, stderr);
        return res.status(500).json({ success: false, message: 'Error running detector' });
      }

      try {
        const parsed = JSON.parse(stdout);
        return res.status(200).json({ success: true, data: parsed });
      } catch (parseErr) {
        console.error('Error parsing detector output', parseErr, stdout);
        return res.status(500).json({ success: false, message: 'Invalid detector output' });
      }
    });

  } catch (error) {
    console.error('verifyFrame error:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
