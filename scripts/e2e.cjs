/* End-to-end test of the web app with mocked AI providers (no API key or network needed).
 *
 *   npm run build && node scripts/e2e.cjs [--shots <dir>]
 *
 * Requires Playwright (`require('playwright')`). Starts `vite preview`, drives the app at phone
 * size through the main flows and checks what is sent to each provider.
 */
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const PORT = 4179;
const URL = `http://localhost:${PORT}/`;
const shotsArg = process.argv.indexOf('--shots');
const SHOTS = shotsArg > -1 ? process.argv[shotsArg + 1] : null;

const KNIGHT_QUESTIONS = {
  intro_fr: 'Ces questions sont facultatives : réponds à celles qui t’inspirent.',
  questions: [
    { id: 'q1', question: 'Quel type d’armure ?', options: ['Plates d’acier', 'Cotte de mailles', 'Armure noire', 'Armure dorée'], multiple: false },
    { id: 'q2', question: 'Quel décor ?', options: ['Champ de bataille', 'Château', 'Forêt brumeuse', 'Salle du trône'], multiple: false },
    { id: 'q3', question: 'Quelle ambiance ?', options: ['Aube dorée', 'Orage', 'Neige', 'Coucher de soleil'], multiple: true },
  ],
};

const KNIGHT_RESULT = {
  analysis: {
    subject_fr: 'Un chevalier médiéval en armure de plates, rendu comme une vraie photo de cinéma.',
    key_traits_fr: ['Armure de plates en acier patiné', 'Cape rouge usée', 'Épée longue', 'Forêt brumeuse à l’aube'],
    is_licensed_character: false,
    character_name: '',
    franchise: '',
    is_real_person: false,
  },
  prompt:
    'A cinematic photograph of a battle-worn medieval knight in full steel plate armor with scratched, weathered surfaces and brass rivets, a tattered crimson cloak over his shoulders, gripping a long sword planted in the mossy ground. He stands in a misty pine forest at dawn, golden god rays cutting through the fog behind him. Medium-long shot, eye-level, 50mm lens, f/2.0, shallow depth of field, realistic metal reflections, visible breath in the cold air, natural skin texture on his scarred face, muted teal-and-amber color grade, film grain. Vertical 2:3 portrait format.',
  negative_prompt: '',
  parameters: '',
  short_prompt:
    'Cinematic photo of a battle-worn knight in scratched steel plate armor and tattered crimson cloak, long sword in the ground, misty pine forest at dawn, god rays, 50mm, shallow depth of field, film grain. Vertical 2:3.',
  prompt_fr:
    'Une photographie cinématographique d’un chevalier médiéval marqué par les combats, en armure de plates d’acier rayée…',
  copyright_notes_fr: '',
  tips_fr: ['Dans ChatGPT, demande « format portrait 2:3 » si l’image sort carrée.', 'Ajoute « hyper-realistic » si le rendu fait trop illustration.'],
};

const NINJA_RESULT = {
  analysis: {
    subject_fr: 'Un jeune ninja aux cheveux blonds en pointes, en tenue orange et noire, version réelle.',
    key_traits_fr: ['Cheveux blonds en pointes', 'Yeux bleus', 'Trois fines marques sur chaque joue', 'Survêtement orange et noir', 'Bandeau frontal avec plaque métallique gravée'],
    is_licensed_character: true,
    character_name: 'Naruto Uzumaki',
    franchise: 'Naruto',
    is_real_person: false,
  },
  prompt:
    'A live-action film still of an original character design: a 17-year-old young man with spiky, sun-bleached blond hair styled into sharp gelled spikes, bright blue eyes and three thin whisker-like scars on each cheek, wearing a worn orange and black zip-up training jumpsuit and a dark blue cloth headband with an engraved metal forehead plate bearing a simple swirl symbol. Confident grin, fists raised in a fighting stance on a wooden rooftop of a traditional Japanese village at sunset. Shot on a full-frame camera, 85mm lens, f/1.8, warm rim light, realistic skin texture and fabric folds, cinematic color grading --ar 2:3 --style raw --s 150 --no anime, cartoon, illustration, text',
  negative_prompt: '',
  parameters: '--ar 2:3 --style raw --s 150 --no anime, cartoon, illustration, text',
  short_prompt: 'Live-action still, original character: young man, gelled blond spikes, whisker-like cheek scars, orange-black jumpsuit, engraved metal headband, fighting stance on a village rooftop at sunset, 85mm',
  prompt_fr: 'Une image de film en prises de vue réelles d’un personnage original : un jeune homme de 17 ans aux cheveux blonds en pointes…',
  copyright_notes_fr:
    'Nom du personnage, de la série et du village retirés ; le symbole du bandeau est décrit comme « une simple spirale gravée ».',
  tips_fr: ['Ajoute ton image en Omni Reference (--oref <url> --ow 100) pour garder la ressemblance.'],
};

function sse(text) {
  const events = [
    ['message_start', { type: 'message_start', message: { id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 1 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(0, 40) } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(40) } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 900 } }],
    ['message_stop', { type: 'message_stop' }],
  ];
  return events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
}

async function waitForServer(url, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* not yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('preview server did not start');
}

(async () => {
  const root = path.resolve(__dirname, '..');
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
    detached: true, // own process group, so the whole npx → vite tree can be stopped
  });
  const stopServer = () => {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  };
  let browser;
  try {
    await waitForServer(URL);
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 400, height: 860 }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const shot = async (name) => {
      if (!SHOTS) return;
      await page.waitForTimeout(400); // let screen and sheet transitions finish
      await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    };

    // ---------------------------------------------------------------- Gemini mocks
    const geminiCalls = [];
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const req = route.request();
      if (req.method() === 'GET') {
        return route.fulfill({ json: { models: [{ name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] }] } });
      }
      const body = JSON.parse(req.postData());
      geminiCalls.push({ url: req.url(), headers: req.headers(), body });
      const system = body.systemInstruction.parts[0].text;
      const user = body.contents[0].parts.at(-1).text;
      let payload;
      if (system.includes('Ask the few questions')) payload = KNIGHT_QUESTIONS;
      else if (user.includes('Change requested by the user')) payload = { ...KNIGHT_RESULT, prompt: KNIGHT_RESULT.prompt.replace('at dawn', 'at night under heavy rain') };
      else payload = KNIGHT_RESULT;
      await new Promise((r) => setTimeout(r, 400));
      return route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] }, finishReason: 'STOP' }] } });
    });

    await page.goto(URL);
    await page.waitForSelector('text=Prompt Parfait');
    await shot('01-accueil');

    // Generate without key → redirected to settings
    await page.getByTestId('description').fill('un chevalier');
    await page.getByTestId('generate').click();
    await page.waitForSelector('text=Réglages');
    await page.getByTestId('provider-gemini').click();
    await page.getByTestId('api-key').fill('test-gemini-key');
    await page.getByTestId('test-key').click();
    await page.waitForSelector('text=Clé valide');
    await shot('02-reglages');

    // Short description → optional questions
    await page.getByTestId('tab-create').click();
    await page.getByTestId('generate').click();
    await page.waitForSelector('[data-testid="question"]');
    assert.equal(await page.locator('[data-testid="question"]').count(), 3);
    await page.getByRole('button', { name: 'Forêt brumeuse' }).click();
    await page.getByRole('button', { name: 'Aube dorée' }).click();
    await page.getByRole('button', { name: 'Neige' }).click();
    await shot('03-questions');
    await page.getByTestId('answer-questions').click();
    await page.waitForSelector('[data-testid="main-prompt"]');
    await shot('04-resultat');

    const genCall = geminiCalls.at(-1);
    assert.equal(genCall.headers['x-goog-api-key'], 'test-gemini-key');
    assert.match(genCall.url, /models\/gemini-flash-latest:generateContent$/);
    const genUser = genCall.body.contents[0].parts.at(-1).text;
    assert.match(genUser, /Quel décor \? → Forêt brumeuse/);
    assert.match(genUser, /Quelle ambiance \? → Aube dorée, Neige/);
    assert.match(genUser, /Target generator: ChatGPT/);
    assert.match(genUser, /Requested style: Photo réaliste/);
    assert.equal(genCall.body.generationConfig.responseMimeType, 'application/json');

    // Copy
    await page.getByTestId('copy-main').click();
    await page.waitForSelector('[data-testid="toast"]');
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(clip, KNIGHT_RESULT.prompt);

    // Refine
    await page.getByTestId('refine-input').fill('de nuit sous la pluie');
    await page.getByTestId('refine').click();
    await page.waitForSelector('text=Prompt ajusté');
    assert.match(await page.getByTestId('main-prompt').innerText(), /at night under heavy rain/);

    // History
    await page.getByTestId('tab-history').click();
    assert.equal(await page.locator('[data-testid="history-item"]').count(), 2);
    await shot('05-historique');

    // ---------------------------------------------------------------- Claude (official SDK) with an image
    const claudeCalls = [];
    await page.route('https://api.anthropic.com/**', async (route) => {
      const req = route.request();
      claudeCalls.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData() || '{}') });
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse(JSON.stringify(NINJA_RESULT)) });
    });
    await page.getByTestId('tab-settings').click();
    await page.getByTestId('provider-anthropic').click();
    await page.getByTestId('api-key').fill('sk-ant-test');
    await page.getByTestId('tab-create').click();

    // Make a reference image
    const imgPage = await context.newPage();
    await imgPage.setContent('<div style="width:300px;height:400px;background:linear-gradient(#f97316,#111);display:grid;place-items:center;font:bold 40px sans-serif;color:#fde047">NINJA</div>');
    const imgPath = path.join(require('node:os').tmpdir(), 'pp-e2e-ref.png');
    await imgPage.locator('div').screenshot({ path: imgPath });
    await imgPage.close();

    // A photo the WebView cannot decode (HEIC): explained, not added.
    await page.getByTestId('file-input').setInputFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('not really an image') });
    await page.waitForSelector('[data-testid="toast"] >> text=HEIC non prise en charge');
    assert.equal(await page.locator('.image-tile img').count(), 0);
    await shot('06a-erreur-heic');
    await page.getByTestId('toast').click(); // tap to dismiss
    await page.waitForSelector('[data-testid="toast"]', { state: 'hidden', timeout: 1000 });

    await page.getByTestId('file-input').setInputFiles(imgPath);
    await page.waitForSelector('.image-tile img');
    await page.getByTestId('description').fill('en version réelle, sur un toit au coucher du soleil');
    await page.getByRole('radio', { name: 'Midjourney' }).click();
    await shot('06-creation-image');
    await page.getByTestId('generate').click();
    await page.waitForSelector('text=Personnage sous licence détecté');
    await shot('07-resultat-licence');

    const call = claudeCalls.at(-1);
    assert.match(call.url, /\/v1\/messages/);
    // The SDK sends the API key as a bearer token (older versions used x-api-key).
    assert.ok(call.headers.authorization === 'Bearer sk-ant-test' || call.headers['x-api-key'] === 'sk-ant-test', 'API key sent');
    assert.equal(call.headers['anthropic-dangerous-direct-browser-access'], 'true');
    assert.match(call.headers['anthropic-beta'] || '', /server-side-fallback-2026-07-01/);
    assert.equal(call.body.model, 'claude-opus-5-5');
    assert.equal(call.body.stream, true);
    assert.equal(call.body.fallbacks, 'default');
    assert.equal(call.body.output_config.format.type, 'json_schema');
    assert.equal(call.body.output_config.effort, 'medium');
    assert.equal(call.body.system[0].cache_control.type, 'ephemeral');
    const content = call.body.messages[0].content;
    assert.equal(content[0].type, 'image');
    assert.equal(content[0].source.media_type, 'image/jpeg');
    assert.ok(content[0].source.data.length > 1000);
    assert.match(content[1].text, /Target generator: Midjourney/);
    assert.match(content[1].text, /Reference images: 1 attached/);

    // Midjourney: copy includes parameters exactly once
    await page.getByTestId('copy-main').click();
    const clip2 = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal((clip2.match(/--ar 2:3/g) || []).length, 1, 'parameters appended once');

    // ---------------------------------------------------------------- errors
    await page.unroute('https://api.anthropic.com/**');
    await page.route('https://api.anthropic.com/**', (route) =>
      route.fulfill({ status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }),
    );
    await page.getByRole('button', { name: 'Nouveau prompt' }).click();
    await page.getByTestId('description').fill('une magicienne steampunk avec des lunettes en cuivre et un long manteau de cuir, debout dans un atelier rempli d’engrenages, de vapeur et de lampes à huile qui brillent');
    await page.getByTestId('generate').click();
    await page.waitForSelector('[data-testid="error-message"]');
    assert.match(await page.getByTestId('error-message').innerText(), /Clé API Claude invalide/);
    await shot('08-erreur');
    await page.getByRole('button', { name: 'Ouvrir les réglages' }).click();
    await page.waitForSelector('text=Clé API Claude');

    // ---------------------------------------------------------------- OpenAI-compatible
    const openaiCalls = [];
    await page.route('https://api.openai.com/**', async (route) => {
      openaiCalls.push(JSON.parse(route.request().postData()));
      return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(KNIGHT_RESULT) }, finish_reason: 'stop' }] } });
    });
    await page.getByTestId('provider-openai').click();
    await page.getByTestId('api-key').fill('sk-openai-test');
    await page.getByTestId('tab-create').click();
    await page.getByTestId('generate').click();
    await page.waitForSelector('[data-testid="main-prompt"]');
    assert.equal(openaiCalls[0].model, 'gpt-5-mini');
    assert.deepEqual(openaiCalls[0].response_format, { type: 'json_object' });

    assert.deepEqual(errors.filter((e) => !/401|Failed to load resource/.test(e)), [], 'no console errors');
    console.log('E2E OK —', geminiCalls.length, 'Gemini calls,', claudeCalls.length, 'Claude calls,', openaiCalls.length, 'OpenAI calls');
  } finally {
    await browser?.close();
    stopServer();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
