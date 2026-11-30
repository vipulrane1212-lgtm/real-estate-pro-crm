const LIVE_URL = 'https://real-estate-pro-crm.vercel.app';

// Mock 1x1 png
const dummyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function testLive() {
  console.log('Testing live Vercel image upload and project submission...');

  // 1. Upload mock photo
  const formData = new FormData();
  const blob = new Blob([dummyPng], { type: 'image/png' });
  formData.append('file', blob, 'lucknow-project-plan.png');

  const uploadRes = await fetch(`${LIVE_URL}/api/project-submissions/upload`, {
    method: 'POST',
    body: formData,
  });

  const uploadData = await uploadRes.json();
  console.log('Live Upload Status:', uploadRes.status, uploadData);
  if (!uploadRes.ok || !uploadData.url) {
    throw new Error('Live upload failed');
  }

  // 2. Submit Project on Vercel
  const submitRes = await fetch(`${LIVE_URL}/api/project-submissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_name: 'Omaxe City Heights (Live Vercel Verification)',
      project_type: 'Luxury Apartments',
      location: 'Amar Shaheed Path, Lucknow',
      price_range: '₹85.00 Lakh - ₹1.75 Cr',
      price_min: 8500000,
      price_max: 17500000,
      description: 'Verified live submission from builder portal with direct photo uploads.',
      photos: [uploadData.url],
      client_name: 'Omaxe Builders (Manish Trivedi)',
      client_phone: '+91 98390 88888',
      client_email: 'manish@omaxe.com',
    }),
  });

  const submitData = await submitRes.json();
  console.log('Live Submission Status:', submitRes.status, submitData);
  if (!submitRes.ok || !submitData.submission?.id) {
    throw new Error('Live submission failed');
  }

  console.log('\n✅ 100% SUCCESS: Live Vercel submission verified with uploaded photo!');
  console.log('Submission ID:', submitData.submission.id);
  console.log('Photo URL:', submitData.submission.photos);
}

testLive().catch((e) => {
  console.error('Test failed:', e);
  process.exit(1);
});
