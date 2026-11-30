const LIVE_URL = 'https://real-estate-pro-crm.vercel.app';

async function checkLive() {
  console.log(`Checking live Vercel deployment at ${LIVE_URL}...`);

  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      const res = await fetch(`${LIVE_URL}/submit-project`);
      const html = await res.text();

      // Check if the white theme text or new form content is live
      const isNewPortalLive = html.includes('Submit Your Project to Diksha Real Estate') && html.includes('upload photos or drag and drop');
      
      console.log(`[Attempt ${attempt}] Status: ${res.status}, New portal deployed: ${isNewPortalLive}`);

      if (isNewPortalLive) {
        console.log('\n🎉 SUCCESS: Latest commit is LIVE on Vercel!');
        console.log(`Live URL: ${LIVE_URL}/submit-project`);
        return true;
      }
    } catch (err) {
      console.log(`[Attempt ${attempt}] Request error: ${err.message}`);
    }

    // Wait 8 seconds before retrying
    await new Promise((r) => setTimeout(r, 8000));
  }

  console.log('Timeout waiting for Vercel deployment. It may take a couple minutes for Vercel build to complete.');
  return false;
}

checkLive().catch(console.error);
