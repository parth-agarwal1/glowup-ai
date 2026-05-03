import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'fs';
dotenv.config();

const API_KEY = process.env.PERFECTCORP_API_KEY;
const API_BASE = 'https://yce-api-01.perfectcorp.com';
const TEST_IMG = 'C:\\Users\\parth\\.gemini\\antigravity\\brain\\703cd5a2-2de9-4fe7-af7d-e4575ba43ab7\\good_face_1777373328470.png';

const SKIN_ACTIONS = [
  "hd_wrinkle", "hd_pore", "hd_texture", "hd_acne",
  "hd_oiliness", "hd_radiance", "hd_eye_bag", "hd_age_spot",
  "hd_dark_circle", "hd_droopy_upper_eyelid", "hd_droopy_lower_eyelid",
  "hd_firmness", "hd_moisture", "hd_redness"
];

async function runTest() {
  try {
    const fileBuffer = readFileSync(TEST_IMG);
    
    console.log('1. Creating file entry...');
    const fileRes = await fetch(`${API_BASE}/s2s/v2.0/file/skin-analysis`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: [{ content_type: 'image/png', file_name: 'test.png', file_size: fileBuffer.length }] })
    });
    const fileData = await fileRes.json();
    const fileInfo = fileData.data?.files?.[0] || fileData.result?.files?.[0];
    if (!fileInfo) throw new Error('File entry failed: ' + JSON.stringify(fileData));
    
    console.log('2. Uploading image...');
    const uploadHeaders = fileInfo.requests[0].headers || {};
    uploadHeaders['Content-Length'] = fileBuffer.length;
    const uploadRes = await fetch(fileInfo.requests[0].url, {
      method: fileInfo.requests[0].method || 'PUT',
      headers: uploadHeaders,
      body: fileBuffer
    });
    if (!uploadRes.ok) throw new Error('Upload failed');
    
    console.log('3. Starting analysis...');
    const taskRes = await fetch(`${API_BASE}/s2s/v2.0/task/skin-analysis`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ src_file_id: fileInfo.file_id, dst_actions: SKIN_ACTIONS, format: "json" })
    });
    const taskData = await taskRes.json();
    const taskId = taskData.data?.task_id || taskData.result?.task_id;
    if (!taskId) throw new Error('Task creation failed: ' + JSON.stringify(taskData));
    
    console.log('4. Polling for results...');
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 3000));
      const statusRes = await fetch(`${API_BASE}/s2s/v2.0/task/skin-analysis/${taskId}`, {
        headers: { 'Authorization': `Bearer ${API_KEY}` }
      });
      const statusData = await statusRes.json();
      const status = statusData.data?.task_status || statusData.result?.task_status;
      console.log(`Poll ${i+1}: ${status}`);
      if (status === 'success') {
        const fullResult = statusData.data || statusData.result;
        writeFileSync('raw_api_result.json', JSON.stringify(fullResult, null, 2));
        console.log('Done! Wrote to raw_api_result.json');
        return;
      } else if (status === 'error') {
        console.error('Error:', statusData);
        return;
      }
    }
  } catch (err) {
    console.error(err);
  }
}
runTest();
