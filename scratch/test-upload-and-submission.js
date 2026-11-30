const http = require('http');

// Small valid 1x1 transparent PNG buffer
const dummyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

function uploadFile() {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
    let body = '';
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="file"; filename="site-layout-map.png"\r\n`;
    body += `Content-Type: image/png\r\n\r\n`;

    const headBuf = Buffer.from(body, 'utf-8');
    const tailBuf = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8');
    const fullPayload = Buffer.concat([headBuf, dummyPng, tailBuf]);

    const req = http.request(
      {
        hostname: 'localhost',
        port: 3000,
        path: '/api/project-submissions/upload',
        method: 'POST',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': fullPayload.length,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: data });
          }
        });
      }
    );

    req.on('error', reject);
    req.write(fullPayload);
    req.end();
  });
}

function submitProject(payload) {
  return new Promise((resolve, reject) => {
    const jsonStr = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: 'localhost',
        port: 3000,
        path: '/api/project-submissions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(jsonStr),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch (e) {
            resolve({ status: res.statusCode, raw: data });
          }
        });
      }
    );

    req.on('error', reject);
    req.write(jsonStr);
    req.end();
  });
}

async function run() {
  console.log('--- 1. Testing Direct Image Upload (/api/project-submissions/upload) ---');
  const uploadRes = await uploadFile();
  console.log('Upload Status:', uploadRes.status);
  console.log('Upload Result:', uploadRes.body || uploadRes.raw);

  if (uploadRes.status !== 200 || !uploadRes.body?.url) {
    console.error('Upload failed!');
    process.exit(1);
  }

  const uploadedImageUrl = uploadRes.body.url;
  console.log('Uploaded Image URL:', uploadedImageUrl);

  console.log('\n--- 2. Testing Public Project Submission with Uploaded Photo ---');
  const submitRes = await submitProject({
    project_name: 'Shalimar Grand Valley (Test Suite)',
    project_type: 'Luxury Apartments',
    location: 'Shaheed Path, Lucknow',
    price_range: '₹1.10 Cr - ₹2.50 Cr',
    price_min: 11000000,
    price_max: 25000000,
    description: 'Direct builder submission test with uploaded photos and verified LDA approval.',
    photos: [uploadedImageUrl, 'https://drive.google.com/sample-brochure-link'],
    client_name: 'Shalimar Corp (Anil Gupta)',
    client_phone: '+91 98390 99999',
    client_email: 'anil@shalimarcorp.com',
  });

  console.log('Submission Status:', submitRes.status);
  console.log('Submission Body:', submitRes.body);

  if (submitRes.status === 201 && submitRes.body?.submission?.id) {
    console.log('\n✅ PASS: Public project submission with uploaded image created successfully!');
    console.log('Submission ID:', submitRes.body.submission.id);
    console.log('Photos:', submitRes.body.submission.photos);
  } else {
    console.error('Project submission failed!');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
