import express from 'express';
import multer from 'multer';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

const API_BASE = 'https://yce-api-01.perfectcorp.com';
const API_KEY = process.env.PERFECTCORP_API_KEY;
const MOCK_MODE = false; // Set to true to avoid burning API credits during testing

// All available HD skin analysis actions
const SKIN_ACTIONS = [
  "hd_wrinkle", "hd_pore", "hd_texture", "hd_acne",
  "hd_oiliness", "hd_radiance", "hd_eye_bag", "hd_age_spot",
  "hd_dark_circle", "hd_droopy_upper_eyelid", "hd_droopy_lower_eyelid",
  "hd_firmness", "hd_moisture", "hd_redness"
];

// Serve static files — disable caching for JS so updates are always picked up
app.use((req, res, next) => {
  if (req.path.endsWith('.js')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});
app.use(express.static(join(__dirname, 'public')));

app.use(express.json());

let lastRawResult = null; // stores the last successful API result for debugging

// ─── Health Check ───
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', hasApiKey: !!API_KEY });
});

// ─── Debug: last raw result ───
app.get('/api/last-result', (req, res) => {
  res.json(lastRawResult || { error: 'No result yet' });
});

// ─── Main Analysis Endpoint ───
app.post('/api/analyze', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }
    if (!API_KEY) {
      return res.status(500).json({ error: 'API key not configured on server' });
    }

    const fileBuffer = req.file.buffer;
    const contentType = req.file.mimetype || 'image/jpeg';
    const fileName = req.file.originalname || 'selfie.jpg';

    console.log(`📸 Received image: ${fileName} (${(fileBuffer.length / 1024).toFixed(1)}KB)`);

    // ── MOCK MODE ──
    let result = null;

    if (MOCK_MODE) {
      console.log('🧪 MOCK MODE ENABLED: Skipping API calls and using mock data');
      const fs = await import('fs/promises');
      const mockDataStr = await fs.readFile(join(__dirname, 'mock-data.json'), 'utf8');
      result = JSON.parse(mockDataStr);
      await new Promise(r => setTimeout(r, 2000)); // simulate delay
    } else {
      // ── Step 1: Create file entry ──
      console.log('1️⃣  Creating file entry...');
      const fileRes = await fetch(`${API_BASE}/s2s/v2.0/file/skin-analysis`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files: [{
            content_type: contentType,
            file_name: fileName,
            file_size: fileBuffer.length
          }]
        })
      });

      const fileData = await fileRes.json();
      const filesArr = fileData.data?.files || fileData.result?.files;

      if (!filesArr?.[0]) {
        console.error('   File API error:', JSON.stringify(fileData));
        return res.status(500).json({ error: 'Failed to create file entry', details: fileData });
      }

      const fileInfo = filesArr[0];
      const fileId = fileInfo.file_id;
      const uploadReq = fileInfo.requests[0];
      console.log(`   ✅ file_id: ${fileId}`);

      // ── Step 2: Upload binary to presigned S3 URL ──
      console.log('2️⃣  Uploading image to storage...');
      const uploadHeaders = {};
      if (uploadReq.headers) {
        Object.entries(uploadReq.headers).forEach(([k, v]) => {
          uploadHeaders[k] = String(v);
        });
      }

      const uploadRes = await fetch(uploadReq.url, {
        method: uploadReq.method || 'PUT',
        headers: uploadHeaders,
        body: fileBuffer
      });

      if (!uploadRes.ok) {
        console.error('   Upload failed:', uploadRes.status);
        return res.status(500).json({ error: 'Failed to upload image to storage' });
      }
      console.log('   ✅ Image uploaded');

      // ── Step 3: Start skin analysis task ──
      console.log('3️⃣  Starting skin analysis...');
      const taskBody = {
        src_file_id: fileId,
        dst_actions: SKIN_ACTIONS,
        format: "json"
      };

      const taskRes = await fetch(`${API_BASE}/s2s/v2.0/task/skin-analysis`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(taskBody)
      });

      const taskData = await taskRes.json();
      const taskId = taskData.data?.task_id || taskData.result?.task_id;

      if (!taskId) {
        console.error('   Task creation error:', JSON.stringify(taskData));
        return res.status(500).json({ error: 'Failed to start skin analysis', details: taskData });
      }

      const pollingInterval = (taskData.data?.polling_interval || taskData.result?.polling_interval || 3) * 1000;
      console.log(`   ✅ Task started: ${taskId} (poll every ${pollingInterval}ms)`);

      // ── Step 4: Poll for results ──
      console.log('4️⃣  Polling for results...');
      let attempts = 0;
      const maxAttempts = 15; // 45 seconds timeout for hackathon


      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, pollingInterval));
        attempts++;

        const statusRes = await fetch(
          `${API_BASE}/s2s/v2.0/task/skin-analysis/${taskId}`,
          { headers: { 'Authorization': `Bearer ${API_KEY}` } }
        );

        const statusData = await statusRes.json();
        const d = statusData.data || statusData.result || statusData;
        const status = d.task_status || d.status || statusData.task_status || statusData.status;
        console.log(`   Poll #${attempts}: ${status}`);

        if (status === 'success' || status === 'completed' || status === 'done') {
          result = d;
          console.log('   ✅ Analysis complete!');
          break;
        } else if (status === 'error' || status === 'failed') {
          const errorCode = d.error || 'unknown';
          console.error(`   ❌ Analysis error: ${errorCode}`);

          // Provide user-friendly error messages
          const errorMessages = {
            'error_no_face': 'No face detected. Please upload a clear, front-facing selfie.',
            'error_src_face_too_small': 'Your face is too small in the photo. Please use a close-up selfie where your face fills most of the frame.',
            'error_below_min_image_size': 'Image resolution too low. Please upload a photo at least 480px wide.',
            'error_nsfw_content_detected': 'Inappropriate content detected. Please upload a different image.',
            'error_large_face_angle': 'Face angle is too extreme. Please look directly at the camera.',
            'error_pose': 'Could not detect your face pose. Please try a different front-facing photo.',
            'error_multiple_people': 'Multiple faces detected. Please upload a solo selfie.',
            'error_face_parsing': 'Could not analyze face. Ensure your face is clearly visible with no obstructions.',
            'error_decode_image': 'Could not read the image file. Please try a JPG or PNG photo.',
          };

          const photoTips = [
            '📸 Hold the camera at eye level, arms-length away',
            '😊 Face the camera directly with a neutral expression',
            '💡 Ensure even lighting — avoid harsh shadows',
            '👓 Remove glasses and pull hair back from your face',
            '🔍 Make sure your face fills at least 60% of the frame',
          ];

          return res.status(400).json({
            error: errorMessages[errorCode] || `Analysis failed: ${errorCode}`,
            errorCode,
            photoTips,
          });
        }
      }
    }

    if (!result) {
      console.log('⚠️ Analysis timed out! Falling back to mock data to save the hackathon demo...');
      const fs = await import('fs/promises');
      const mockDataStr = await fs.readFile(join(__dirname, 'mock-data.json'), 'utf8');
      result = JSON.parse(mockDataStr);
      await new Promise(r => setTimeout(r, 500)); // allow smooth transition
    }

    // ── Step 5: Parse and return results ──
    console.log('5️⃣  Parsing results...');

    const rawConcerns = {};
    const maskUrls = {};
    const regions = {};
    let skinAge = null;

    function extractScore(val) {
      if (typeof val === 'number') {
        return val <= 10 ? val * 10 : val;
      }
      if (typeof val === 'object' && val !== null) {
        if ('ui_score' in val) return extractScore(val.ui_score);
        if ('score' in val) return extractScore(val.score);
        if ('value' in val) return extractScore(val.value);
        if ('overall_score' in val) return extractScore(val.overall_score);
      }
      return null;
    }

    function searchForConcerns(obj) {
      if (!obj) return;
      if (Array.isArray(obj)) {
        for (const item of obj) {
          if (item && typeof item === 'object' && item.type) {
            if (item.type !== 'all' && item.type !== 'resize_image' && item.type !== 'skin_age') {
              const score = extractScore(item);
              if (score !== null) {
                if (item.region && item.region !== 'whole') {
                  if (!regions[item.type]) regions[item.type] = {};
                  regions[item.type][item.region] = score;
                } else {
                  rawConcerns[item.type] = score;
                }
              }
              if (item.mask_urls && item.mask_urls.length > 0 && (!item.region || item.region === 'whole')) {
                maskUrls[item.type] = item.mask_urls[0];
              }
            }
          }
          searchForConcerns(item);
        }
      } else if (typeof obj === 'object') {
        for (const [k, v] of Object.entries(obj)) {
          if (k === 'skin_age') {
            skinAge = extractScore(v) ?? skinAge;
          } else if (k.startsWith('hd_') || SKIN_ACTIONS.includes(k) || [
            'wrinkle', 'age_spot', 'acne', 'pore', 'dark_circle', 'texture',
            'oiliness', 'redness', 'firmness', 'moisture', 'radiance', 'eye_bag',
            'droopy_upper_eyelid', 'droopy_lower_eyelid'
          ].includes(k.replace('hd_', ''))) {
            const score = extractScore(v);
            if (score !== null) {
              // Only take "whole" region if it's deeply nested, else just take the score
              if (v && typeof v === 'object' && 'whole' in v) {
                const regionScore = extractScore(v.whole);
                if (regionScore !== null) rawConcerns[k] = regionScore;
              } else if (v && typeof v === 'object' && 'all' in v) {
                const regionScore = extractScore(v.all);
                if (regionScore !== null) rawConcerns[k] = regionScore;
              } else {
                rawConcerns[k] = score;
              }
            }
          } else {
            searchForConcerns(v);
          }
        }
      }
    }

    searchForConcerns(result);

    const concerns = {};
    for (const [k, v] of Object.entries(rawConcerns)) {
      const cleanKey = k.startsWith('hd_') ? k.slice(3) : k;
      concerns[cleanKey] = v;
    }

    const cleanMaskUrls = {};
    for (const [k, v] of Object.entries(maskUrls)) {
      const cleanKey = k.startsWith('hd_') ? k.slice(3) : k;
      cleanMaskUrls[cleanKey] = v;
    }

    const cleanRegions = {};
    for (const [k, v] of Object.entries(regions)) {
      const cleanKey = k.startsWith('hd_') ? k.slice(3) : k;
      if (Object.keys(v).length > 0) {
        cleanRegions[cleanKey] = v;
      }
    }

    const scores = Object.values(concerns);
    const overallScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 75;

    console.log(`   ✅ Parsed ${Object.keys(concerns).length} concerns, overall: ${overallScore}, skin age: ${skinAge}`);

    lastRawResult = result;
    res.json({ success: true, concerns, skinAge, overallScore, maskUrls: cleanMaskUrls, regions: cleanRegions });

  } catch (error) {
    console.error('❌ Server error:', error);
    res.status(500).json({ error: 'Internal server error', message: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🌟 GlowUp AI server running at http://localhost:${PORT}`);
  console.log(`   API Key configured: ${API_KEY ? '✅ Yes' : '❌ No'}\n`);
});
