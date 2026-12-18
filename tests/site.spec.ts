import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { languages, homePath } from '../src/data/languages';

test('the homepage opens the atlas with data and borders under its own path', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'History Atlas' }).click();
  await expect(page).toHaveURL(/\/history-atlas\/\?lang=en$/);
  await expect(page.getByRole('searchbox', { name: 'Search records' })).toBeVisible();
  await expect(page.locator('#find-polity')).toContainText('Polities');

  await page.goto('/ko/');
  await page.getByRole('link', { name: '세계사 아틀라스' }).click();
  await expect(page).toHaveURL(/\/history-atlas\/$/);
  await expect(page.getByRole('searchbox', { name: '기록 검색' })).toBeVisible();
  await page.goto('/history-atlas/?year=1275&focus=east-asia');
  await expect(page.locator('.boundary-status')).toContainText('1259');
});

test('all languages render, have reciprocal links, and fit mobile screens', async ({ page }) => {
  for (const language of languages) {
    await page.setViewportSize({ width: 375, height: 812 });
    const response = await page.goto(homePath(language.code));
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', language.code === 'zh' ? 'zh-CN' : language.code);
    await expect(page.locator('html')).toHaveAttribute('dir', ['ar', 'fa'].includes(language.code) ? 'rtl' : 'ltr');
    await expect(page.locator('h1')).toHaveText(language.code === 'ko' ? '송준현' : 'Joon-Hyun Song');
    const portrait = page.locator('img.portrait');
    await expect(portrait).toBeVisible();
    await expect(portrait).toHaveAttribute('alt', language.code === 'ko' ? '송준현' : 'Joon-Hyun Song');
    await expect(portrait).toHaveAttribute('src', '/images/joon-hyun-song.jpg');
    expect(await portrait.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([1080, 1350]);
    const bounds = await portrait.boundingBox();
    expect(bounds!.width / bounds!.height).toBeCloseTo(0.8, 2);
    await expect(page.locator('.biography p')).toHaveCount(3);
    await expect(page.locator('select option')).toHaveText(languages.map((entry) => entry.name));
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(11);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const id of ['philosophy', 'research', 'about', 'writing', 'interests', 'contact']) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
  }
});

test('language switching keeps the current section and English remains the default', async ({ page }) => {
  await page.goto('/#research');
  await expect(page.locator('#motto')).toHaveText('Humanity in Science, Science for Humanity.');
  await page.selectOption('#language', '/ko/');
  await expect(page).toHaveURL(/\/ko\/#research$/);
  await expect(page.locator('#motto')).toHaveText('사람이 담긴 과학, 사람을 향한 과학.');
  await page.selectOption('#language', '/ar/');
  await expect(page).toHaveURL(/\/ar\/#research$/);
  await page.selectOption('#language', '/');
  await expect(page).toHaveURL(/\/#research$/);
});

test('Korean uses the supplied greeting and name; Korean and English have no AI label', async ({ page }) => {
  for (const path of ['/', '/ko/', '/writing/humanity-in-science/', '/ko/writing/humanity-in-science/']) {
    await page.goto(path);
    await expect(page.locator('.translation-notice, .translation-note')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('AI 번역 초안');
  }
  await page.goto('/ko/');
  await expect(page).toHaveTitle('송준현');
  await expect(page.locator('.greeting')).toHaveText('안녕하세요, 과학하고 글쓰는 사람입니다.');
  await expect(page.locator('.identity')).toContainText('송준현');
  await expect(page.locator('h1')).toHaveText('송준현');
  await expect(page.locator('h1')).toHaveAttribute('lang', 'ko');
  await expect(page.locator('.footer-name')).toHaveText('송준현');
  await expect(page.locator('.biography')).toContainText('계산생물학자');
  await expect(page.locator('.biography')).toContainText('언어를 배우는');
  await expect(page.locator('#research')).toContainText('시간에 따라 달라지는 환경');
});

test('other languages keep a small notice visible while scrolling, with matching source links', async ({ page }) => {
  for (const language of languages.filter((entry) => !['en', 'ko'].includes(entry.code))) {
    await page.setViewportSize({ width: 320, height: 812 });
    await page.goto(homePath(language.code));
    await page.evaluate(() => document.fonts.ready);
    const notice = page.locator('.translation-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toHaveCSS('position', 'fixed');
    await expect(notice.locator('a[lang="ko"]')).toHaveAttribute('href', '/ko/');
    await expect(notice.locator('a[lang="en"]')).toHaveAttribute('href', '/');
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(notice).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => {
      const bounds = await notice.boundingBox();
      const padding = await page.locator('body').evaluate((body) => parseFloat(getComputedStyle(body).paddingBottom));
      return padding >= bounds!.height;
    }).toBe(true);
    const footer = await page.locator('footer').boundingBox();
    const bounds = await notice.boundingBox();
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(bounds!.y + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto(`${homePath(language.code)}writing/humanity-in-science/`);
    await expect(notice).toBeVisible();
    await expect(notice.locator('a[lang="ko"]')).toHaveAttribute('href', '/ko/writing/humanity-in-science/');
    await expect(notice.locator('a[lang="en"]')).toHaveAttribute('href', '/writing/humanity-in-science/');
  }
  await page.goto('/fr/#philosophy');
  await page.locator('.translation-notice a[lang="ko"]').click();
  await expect(page).toHaveURL(/\/ko\/#philosophy$/);
  await expect(page.locator('.translation-notice')).toHaveCount(0);
});

test('about leads the homepage and notes switch to the same translated article', async ({ page }) => {
  await page.goto('/');
  const about = await page.locator('#about').boundingBox();
  const research = await page.locator('#research').boundingBox();
  expect(about!.y).toBeLessThan(research!.y);
  await expect(page.locator('nav a').first()).toHaveAttribute('href', '/#about');
  await expect(page.locator('.biography')).toContainText('computational biologist');
  await expect(page.locator('.biography')).toContainText('learning languages');
  const philosophy = await page.locator('#philosophy').boundingBox();
  expect(research!.y).toBeLessThan(philosophy!.y);
  await expect(page.locator('.career dl > div')).toHaveCount(3);
  await expect(page.locator('.position')).toContainText('Ph.D. student');
  await expect(page.locator('.position')).toContainText('Stony Brook University');
  await expect(page.locator('.position')).toContainText('Department of Applied Mathematics and Statistics');
  await expect(page.locator('.position .track-link')).toHaveText('Computational Biology track');
  await expect(page.locator('.career dd').first()).toContainText('Ph.D. student in Applied Mathematics and Statistics');
  await expect(page.locator('.career dd').first()).toContainText('Computational Biology track');
  await expect(page.locator('.career')).not.toContainText('studies');
  await expect(page.locator('.career')).not.toContainText('ongoing');
  await expect(page.locator('#research')).toContainText('Single-nucleus multiome analysis');
  await expect(page.locator('#research')).toContainText('Agent-based modeling');
  await expect(page.locator('a[href="https://www.khartllan.com/"]')).toHaveCount(1);
  await expect(page.locator('#publications .citation-title a')).toHaveCount(2);
  await expect(page.locator('#preprints .citation-title a')).toHaveCount(3);
  await expect(page.locator('a[href$=".pdf"]')).toHaveCount(0);
  for (const language of languages) {
    await page.goto(homePath(language.code));
    await page.locator('.note-card').click();
    await expect(page).toHaveURL(new RegExp(`${homePath(language.code)}writing/humanity-in-science/$`));
    await expect(page.locator('article p')).toHaveCount(3);
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(11);
    for (const href of await page.locator('link[rel="alternate"]').evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))) {
      expect(href).toContain('/writing/humanity-in-science/');
    }
    await expect(page.locator('.back-link')).toHaveAttribute('href', `${homePath(language.code)}#writing`);
  }
  await page.selectOption('#language', '/ko/writing/humanity-in-science/');
  await expect(page).toHaveURL(/\/ko\/writing\/humanity-in-science\/$/);
  await expect(page.locator('h1')).toHaveText('사람이 담긴 과학, 사람을 향한 과학.');
});

test('Noto fonts load from this site for every script, on headings and body', async ({ page }) => {
  for (const [path, family] of [
    ['/', 'Noto Sans'], ['/ko/', 'Noto Sans KR'], ['/zh/', 'Noto Sans SC'],
    ['/ja/', 'Noto Sans JP'], ['/ar/', 'Noto Sans Arabic'], ['/fa/', 'Noto Sans Arabic'], ['/ru/', 'Noto Sans'],
  ]) {
    const failedFonts: string[] = [];
    const watchFonts = (response: import('@playwright/test').Response) => {
      if (response.url().includes('.woff2') && !response.ok() && response.status() !== 304) {
        failedFonts.push(response.url());
      }
    };
    page.on('response', watchFonts);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const session = await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const { root } = await session.send('DOM.getDocument');
    for (const selector of ['.biography p', '#research h3']) {
      const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
      expect(fonts.some((font) => font.isCustomFont && font.familyName.includes(family))).toBe(true);
    }
    await session.detach();
    expect(failedFonts).toEqual([]);
    const fontURLs = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => url.includes('.woff2')));
    expect(fontURLs.length).toBeGreaterThan(0);
    expect(fontURLs.every((url) => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
    await expect(page.locator('h1')).toHaveCSS('font-family', /Noto Sans/);
    await expect(page.locator('body')).toHaveCSS('font-family', /Noto Sans/);
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    page.off('response', watchFonts);
  }
});

test('all works show complete author lists, preserve author order, and highlight only the owner', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#publications-title')).toHaveText('Publications');
  await expect(page.locator('#preprints-title')).toHaveText('Preprints');
  await expect(page.locator('.citation-item')).toHaveCount(5);
  await expect(page.locator('.author-owner')).toHaveCount(5);
  for (const [id, count, role] of [
    ['apobec-selection', 4, 'First author'], ['immune-tones', 9, 'Co-author'],
    ['acidic-ecosystems', 17, 'Co-first author'], ['parp-persistence', 9, 'Co-first author'],
    ['genome-robustness', 6, 'First author'],
  ] as const) {
    const work = page.locator(`[data-work="${id}"]`);
    await expect(work.locator('.citation-author')).toHaveCount(count);
    await expect(work.locator('.author-owner')).toHaveCount(1);
    await expect(work.locator('.author-role')).toHaveText(role);
    await expect(work.locator('.citation-authors')).not.toContainText(/et al\./i);
  }
  await expect(page.locator('[data-work="immune-tones"] .citation-author').nth(1).locator('strong')).toHaveText('Joon Hyun Song');
  await expect(page.locator('[data-work="parp-persistence"] .citation-author').nth(1).locator('strong')).toHaveText('Joon-Hyun Song');
  await expect(page.locator('[data-work="parp-persistence"] sup')).toHaveCount(2);
  await expect(page.locator('[data-work="acidic-ecosystems"] .citation-author').nth(3).locator('strong')).toHaveText('Joon-Hyun Song');
  await expect(page.locator('#preprints .citation-legend')).toContainText('Equal contribution');
  await expect(page.locator('[data-work="parp-persistence"] .citation-title a')).toHaveAttribute('href', 'https://www.biorxiv.org/content/10.1101/2025.10.08.681266v2.abstract');
  await expect(page.locator('[data-work="acidic-ecosystems"] .citation-title a')).toHaveAttribute('href', 'https://www.biorxiv.org/content/10.64898/2026.01.14.699600v3.abstract');
  await expect(page.locator('[data-work="genome-robustness"] .citation-title a')).toHaveAttribute('href', 'https://www.biorxiv.org/content/10.1101/2024.09.05.611453v3');
  await page.goto('/ko/');
  await expect(page.locator('#publications-title')).toHaveText('학술지 논문');
  await expect(page.locator('#preprints-title')).toHaveText('프리프린트');
  await expect(page.locator('[data-work="parp-persistence"] .author-role')).toHaveText('공동 제1저자');
  await expect(page.locator('[data-work="acidic-ecosystems"] .author-role')).toHaveText('공동 제1저자');
});

test('protected backup pages keep every original paragraph and link', async ({ page }) => {
  for (const path of ['abm-backup', 'abm-backup/privacy']) {
    const response = await page.goto(`/${path}/`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const markdown = readFileSync(`content/${path}/index.md`, 'utf8').replace(/^---[\s\S]*?---\s*/, '');
    for (const paragraph of markdown.split(/\n\s*\n/)) {
      const plain = paragraph.replace(/^#{1,6} /, '').replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
      if (plain) await expect(page.locator('article')).toContainText(plain);
    }
    const links = [...markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1]);
    for (const href of links) await expect(page.locator(`article a[href="${href}"]`)).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
  }
  expect(readFileSync('dist/CNAME', 'utf8').trim()).toBe('joonhyunsong.kr');
});

test('desktop layout, keyboard navigation, and unknown routes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const response = await page.goto('/not-a-page/');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Page not found');
});
