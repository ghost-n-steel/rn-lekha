import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type FrameLocator, type Page } from '@playwright/test';

const HDD_SHOT_DIR = 'D:/agent-browser/screenshots/rn-lekha';

async function saveShot(page: Page, name: string): Promise<void> {
  if (fs.existsSync(HDD_SHOT_DIR)) {
    await page.screenshot({ path: path.join(HDD_SHOT_DIR, name) });
  }
}

async function openEditor(page: Page, urlPath: string = '/'): Promise<FrameLocator> {
  await page.goto(urlPath);
  const iframe = page.locator('iframe');
  await expect(iframe).toHaveCount(1, { timeout: 30_000 });
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('.ProseMirror')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  return frame;
}

async function clearEditor(page: Page, frame: FrameLocator): Promise<void> {
  const pm = frame.locator('.ProseMirror');
  await pm.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(200);
}

test.describe('rn-lekha E2E', () => {
  let pageErrors: string[] = [];
  let consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
  });

  test.afterEach(async () => {
    expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
  });

  test('1. Initial load, icons, Light/Dark mode, and disabled/enabled tooltips', async ({ page }) => {
    const frame = await openEditor(page, '/');
    await expect(frame.locator('.ProseMirror')).toBeVisible();

    const imgStats = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).map((i) => ({
        complete: i.complete,
        nw: i.naturalWidth,
        nh: i.naturalHeight,
      }))
    );
    expect(imgStats.length).toBeGreaterThanOrEqual(23);
    for (const img of imgStats) {
      expect(img.complete).toBe(true);
      expect(img.nw).toBeGreaterThan(0);
      expect(img.nh).toBeGreaterThan(0);
    }

    // Hover disabled Undo button -> tooltip must still appear
    const undoBtn = page.getByTestId('lekha-toolbar-btn-undo');
    await expect(undoBtn).toBeDisabled();
    await undoBtn.hover({ force: true });
    const tooltip = page.getByTestId('lekha-tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Undo');
    await expect(tooltip).toContainText('Ctrl+Z');

    // Hover Bold and Export -> tooltip appears and hides on mouseleave
    await page.getByTestId('lekha-toolbar-btn-bold').hover();
    await expect(tooltip).toContainText('Bold');
    await page.getByTestId('lekha-export-btn').hover();
    await expect(tooltip).toContainText('Export Document');
    await page.mouse.move(640, 400);
    await expect(tooltip).toBeHidden();

    // Toggle Dark/Light mode
    const toggle = page.getByTestId('demo-theme-toggle');
    await toggle.click();
    await expect(toggle).toContainText('Light');
    await page.waitForTimeout(250);
    const darkBg = await frame.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(darkBg).not.toBe('rgb(255, 255, 255)');
    await toggle.click();
    await expect(toggle).toContainText('Dark');
  });

  test('2. Formatting toolbar, Headings sub-toolbar, Checklist strikethrough, and Link bar error', async ({
    page,
  }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');
    await pm.click();

    await page.keyboard.type('Plain ');
    await page.getByTestId('lekha-toolbar-btn-bold').click();
    await page.keyboard.type('Bold');
    await page.getByTestId('lekha-toolbar-btn-bold').click();
    await page.getByTestId('lekha-toolbar-btn-italic').click();
    await page.keyboard.type(' Italic');
    await page.getByTestId('lekha-toolbar-btn-italic').click();
    await page.getByTestId('lekha-toolbar-btn-underline').click();
    await page.keyboard.type(' Under');
    await page.getByTestId('lekha-toolbar-btn-underline').click();
    await page.getByTestId('lekha-toolbar-btn-strike').click();
    await page.keyboard.type(' Strike');
    await page.getByTestId('lekha-toolbar-btn-strike').click();
    await page.getByTestId('lekha-toolbar-btn-code').click();
    await page.keyboard.type(' code');
    await page.getByTestId('lekha-toolbar-btn-code').click();

    await expect(pm.locator('strong')).toContainText('Bold');
    await expect(pm.locator('em')).toContainText('Italic');
    await expect(pm.locator('u')).toContainText('Under');
    await expect(pm.locator('s')).toContainText('Strike');
    await expect(pm.locator('code')).toContainText('code');

    // Headings sub-toolbar
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-heading').click();
    await page.getByTestId('lekha-toolbar-btn-h1').click();
    await page.keyboard.type('Heading One');
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-h2').click();
    await page.keyboard.type('Heading Two');
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-close-headings').click();
    await expect(pm.locator('h1')).toContainText('Heading One');
    await expect(pm.locator('h2')).toContainText('Heading Two');

    // Lists & Quote
    await page.getByTestId('lekha-toolbar-btn-bullet-list').click();
    await page.keyboard.type('Bullet item');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-ordered-list').click();
    await page.keyboard.type('First item');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-quote').click();
    await page.keyboard.type('Wise quote');
    await expect(pm.locator('ul li')).toContainText('Bullet item');
    await expect(pm.locator('ol li')).toContainText('First item');
    await expect(pm.locator('blockquote')).toContainText('Wise quote');

    // Checklist + manual click strikethrough
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.getByTestId('lekha-toolbar-btn-checklist').click();
    await page.keyboard.type('First task');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second task');
    await frame.locator('ul[data-type="taskList"] li').first().locator('input[type="checkbox"]').click();
    const checkedLi = frame.locator('ul[data-type="taskList"] li[data-checked="true"]').first();
    await expect(checkedLi).toBeVisible();
    const textDeco = await checkedLi.locator('div p').evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(textDeco).toContain('line-through');

    // Link bar invalid URL error visibility + valid link + Escape dismissal
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('LinkTarget');
    await pm.evaluate((root) => {
      const sel = window.getSelection();
      if (!sel) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const val = node.nodeValue || '';
        const idx = val.indexOf('LinkTarget');
        if (idx !== -1) {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + 'LinkTarget'.length);
          sel.removeAllRanges();
          sel.addRange(range);
          break;
        }
      }
    });
    await page.waitForTimeout(200);
    await page.getByTestId('lekha-toolbar-btn-link').click();
    const linkInput = page.locator('input[type="url"], input[placeholder*="URL"]').first();
    await expect(linkInput).toBeVisible();
    await linkInput.fill('javascript:alert(1)');
    await linkInput.press('Enter');
    await expect(page.getByTestId('lekha-link-error')).toBeVisible();
    await expect(page.getByTestId('lekha-link-error')).toContainText('Invalid URL');
    await expect(linkInput).toHaveValue('javascript:alert(1)');

    await linkInput.fill('https://example.com');
    await linkInput.press('Enter');
    await expect(pm.locator('a[href="https://example.com"]')).toContainText('LinkTarget');

    // Reopen Link bar and dismiss with Escape
    await pm.locator('a[href="https://example.com"]').click();
    await page.getByTestId('lekha-toolbar-btn-link').click();
    await expect(linkInput).toBeVisible();
    await linkInput.press('Escape');
    await expect(linkInput).toBeHidden();
  });

  test('3. Slash menu preserves scrollTop on hover, hides out-of-view tooltip, and inserts cleanly', async ({
    page,
  }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('/');

    const menuCard = page.locator('[data-lekha-inline-menu-card]');
    await expect(menuCard).toBeVisible();

    // Scroll list down so active item (Text) leaves viewport
    const scrollEl = page.locator('[data-lekha-scroll]');
    await scrollEl.evaluate((el) => {
      el.scrollTop = 260;
      el.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(150);

    const tooltipStateWhenHidden = await page.evaluate(() => {
      const tip = Array.from(document.querySelectorAll('[data-lekha-inline-menu-host] > div')).find(
        (d) => !d.hasAttribute('data-lekha-inline-menu-card')
      ) as HTMLElement | undefined;
      return {
        scrollTop: (document.querySelector('[data-lekha-scroll]') as HTMLElement)?.scrollTop ?? -1,
        display: tip ? getComputedStyle(tip).display : 'missing',
      };
    });
    expect(tooltipStateWhenHidden.scrollTop).toBe(260);
    expect(tooltipStateWhenHidden.display).toBe('none');

    // Hover Callout -> scrollTop stays 260 and tooltip appears inside scroll bounds
    await page.locator('[data-lekha-item-id="callout"]').hover();
    await page.waitForTimeout(250);
    const afterHover = await page.evaluate(() => {
      const sc = document.querySelector('[data-lekha-scroll]') as HTMLElement;
      const scRect = sc.getBoundingClientRect();
      const tip = Array.from(document.querySelectorAll('[data-lekha-inline-menu-host] > div')).find(
        (d) => !d.hasAttribute('data-lekha-inline-menu-card')
      ) as HTMLElement | undefined;
      const tipRect = tip?.getBoundingClientRect();
      return {
        scrollTop: sc.scrollTop,
        display: tip ? getComputedStyle(tip).display : 'missing',
        tipText: tip?.textContent || '',
        tipTop: tipRect?.top ?? -1,
        scTop: scRect.top,
        scBottom: scRect.bottom,
      };
    });
    expect(afterHover.scrollTop).toBe(260);
    expect(afterHover.display).toBe('block');
    expect(afterHover.tipText).toContain('Make writing stand out');
    expect(afterHover.tipTop).toBeGreaterThanOrEqual(afterHover.scTop - 2);
    expect(afterHover.tipTop).toBeLessThanOrEqual(afterHover.scBottom);

    // ArrowDown moves selection to Toggle
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[aria-selected="true"]')).toHaveAttribute('data-lekha-item-id', 'toggle');

    // Click Callout -> inserts Callout cleanly without leaving "/"
    await page.locator('[data-lekha-item-id="callout"]').click();
    await expect(menuCard).toBeHidden();
    await expect(pm.locator('.notion-callout')).toHaveCount(1);
    const bodyText = (await pm.textContent()) || '';
    expect(bodyText.includes('/')).toBe(false);
  });

  test('4. Mentions, WikiLinks, # heading shortcut, and stats grammar/counting', async ({ page }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');
    const stats = page.getByTestId('lekha-stats-bar');

    await pm.click();
    await page.keyboard.type('a');
    await expect(stats).toHaveText('1 word • 1 character');

    await clearEditor(page, frame);
    await page.keyboard.type('@Anuj A');
    await expect(page.locator('[data-lekha-item-id="anuj"]')).toBeVisible();
    await page.locator('[data-lekha-item-id="anuj"]').click();
    await expect(pm.locator('.mention-chip')).toContainText('@Anuj Adhikari');
    await expect(stats).toHaveText('2 words • 15 characters');

    await page.keyboard.press('Enter');
    await page.keyboard.type('#Prod');
    await expect(page.locator('[data-lekha-item-id="1"]')).toBeVisible();
    await page.locator('[data-lekha-item-id="1"]').click();
    await expect(pm.locator('.wikilink-chip').first()).toContainText('Product Roadmap 2026');

    await page.keyboard.press('Enter');
    await page.keyboard.type('[[Des');
    await expect(page.locator('[data-lekha-item-id="2"]')).toBeVisible();
    await page.locator('[data-lekha-item-id="2"]').click();
    await expect(pm.locator('.wikilink-chip').nth(1)).toContainText('Design System & Tokens');

    await page.keyboard.press('Enter');
    await page.keyboard.type('# Heading via hash');
    await expect(pm.locator('h1')).toContainText('Heading via hash');
  });

  test('5. YouTube rejects non-YouTube URLs and renders compact Light/Dark cards', async ({ page }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');

    await page.getByTestId('lekha-toolbar-btn-youtube').click();
    const urlInput = page.locator('input[placeholder*="youtube"]');
    await expect(urlInput).toBeVisible();

    await urlInput.fill('https://evil.com/not-youtube');
    await urlInput.press('Enter');
    await expect(urlInput).toBeVisible();
    await expect(page.getByText(/Enter a valid YouTube video URL/i)).toBeVisible();
    await expect(pm.locator('.youtube-preview-card')).toHaveCount(0);

    await urlInput.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await urlInput.press('Enter');
    await expect(urlInput).toBeHidden();

    const ytCard = pm.locator('.youtube-preview-card');
    await expect(ytCard).toHaveCount(1);
    const thumb = ytCard.locator('.youtube-thumb-img');
    await expect
      .poll(async () => thumb.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    const box = await ytCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThanOrEqual(480);
    await expect(ytCard.locator('.block-close-btn')).toBeVisible();
    await expect(page.getByTestId('lekha-stats-bar')).toHaveText('0 words • 0 characters');
    await saveShot(page, 'pw-01-youtube-light.png');

    await page.getByTestId('demo-theme-toggle').click();
    await page.waitForTimeout(250);
    await saveShot(page, 'pw-02-youtube-dark.png');

    await ytCard.locator('.block-close-btn').click();
    await expect(pm.locator('.youtube-preview-card')).toHaveCount(0);
  });

  test('6. Code block, 4 Callout variants, Editable Toggle (no nesting), and Bookmark layout', async ({
    page,
  }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');

    // Code block + Shift+Enter + language switch
    await page.getByTestId('lekha-toolbar-btn-code-block').click();
    await page.keyboard.type('const ok = true;');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('print(ok)');
    await frame.locator('.code-lang-select').selectOption('python');
    await expect(frame.locator('.code-block-wrapper code.language-python')).toBeVisible();

    // Callout + typing lands inside + 4 distinct variants
    await page.getByTestId('lekha-toolbar-btn-callout').click();
    await page.keyboard.type('Inside Callout text');
    await expect(pm.locator('.notion-callout-body')).toContainText('Inside Callout text');
    const variantColors = await pm.locator('.notion-callout').evaluate((callout) => {
      const badge = callout.querySelector('.notion-callout-badge') as HTMLElement;
      const bgs: string[] = [];
      for (let i = 0; i < 4; i++) {
        bgs.push(getComputedStyle(callout).backgroundColor);
        badge.click();
      }
      return bgs;
    });
    expect(new Set(variantColors).size).toBe(4);

    // Toggle right after Callout must NOT nest inside Callout; typing lands inside Toggle body
    await page.getByTestId('lekha-toolbar-btn-toggle').click();
    await page.keyboard.type('Inside Toggle body');
    await expect(pm.locator('.notion-callout .notion-toggle')).toHaveCount(0);
    await expect(pm.locator('.notion-toggle-content')).toContainText('Inside Toggle body');

    // Edit Toggle title including Space without collapsing <details>
    const titleInput = pm.locator('.notion-toggle-title-input');
    await titleInput.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Custom Toggle Title');
    await expect(titleInput).toHaveValue('Custom Toggle Title');
    await expect(pm.locator('details.notion-toggle')).toHaveAttribute('open', '');

    // Collapse & expand via chevron
    const chevron = pm.locator('.notion-toggle-chevron');
    await chevron.click();
    await expect(pm.locator('details.notion-toggle')).not.toHaveAttribute('open', '');
    await chevron.click();
    await expect(pm.locator('details.notion-toggle')).toHaveAttribute('open', '');

    // Bookmark: no duplicate desc URL, and close button does not overlap "WEB" glyph
    await page.getByTestId('lekha-toolbar-btn-bookmark').click();
    await page.locator('input[placeholder*="https://"]').fill('https://github.com/ghost-n-steel/rn-lekha');
    await page.locator('input[placeholder*="Title"]').fill('rn-lekha GitHub');
    await page.locator('input[placeholder*="Title"]').press('Enter');
    await expect(pm.locator('.notion-bookmark')).toHaveCount(1);
    await expect(pm.locator('.notion-bookmark-desc')).toHaveCount(0);

    const overlapCheck = await pm.locator('.notion-bookmark-container').evaluate((container) => {
      const thumb = container.querySelector('.notion-bookmark-thumb')!;
      const closeBtn = container.querySelector('.bookmark-close-btn')!;
      const closeRect = closeBtn.getBoundingClientRect();
      const textNode = thumb.firstChild!;
      const range = document.createRange();
      range.selectNodeContents(textNode);
      const webRect = range.getBoundingClientRect();
      const overlaps =
        webRect.right > closeRect.left &&
        webRect.left < closeRect.right &&
        webRect.bottom > closeRect.top &&
        webRect.top < closeRect.bottom;
      return { overlaps, webRight: Math.round(webRect.right), closeLeft: Math.round(closeRect.left) };
    });
    expect(overlapCheck.overlaps).toBe(false);

    await saveShot(page, 'pw-03-blocks-light.png');
    await page.getByTestId('demo-theme-toggle').click();
    await page.waitForTimeout(250);
    await saveShot(page, 'pw-04-blocks-dark.png');
  });

  test('7. Smart Paste renders Tip callout, checked task, chips, and clean Toggle summary/body', async ({
    page,
  }) => {
    const frame = await openEditor(page, '/');
    const pm = frame.locator('.ProseMirror');
    await pm.click();

    await pm.evaluate((el) => {
      const md = [
        '- [x] Checked Task',
        '- [ ] Open Task',
        '',
        'Ping @Anuj Adhikari and see [[Product Roadmap 2026]]',
        '',
        '> [!TIP]',
        '> Styled green tip callout!',
        '',
        '<details><summary>Pasted Accordion Title</summary><p>Accordion body</p></details>',
      ].join('\n');
      const dt = new DataTransfer();
      dt.setData('text/plain', md);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });

    await expect(pm.locator('.notion-callout.tip')).toBeVisible();
    const tipBg = await pm.locator('.notion-callout.tip').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(tipBg).toBe('rgb(236, 253, 245)');

    const taskDeco = await pm
      .locator('ul[data-type="taskList"] li[data-checked="true"] > div p')
      .evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(taskDeco).toContain('line-through');

    await expect(pm.locator('.mention-chip')).toContainText('@Anuj Adhikari');
    await expect(pm.locator('.wikilink-chip')).toContainText('Product Roadmap 2026');
    await expect(pm.locator('.notion-toggle-title-input')).toHaveValue('Pasted Accordion Title');
    await expect(pm.locator('.notion-toggle-content')).toHaveText('Accordion body');
  });

  test('8. Header Copy, all 6 Export downloads, compact mode, emptyMentions, and 375px mobile', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const frame = await openEditor(page, '/');
    await frame.locator('.ProseMirror').click();
    await page.keyboard.type('Playwright export verification');

    // Copy feedback
    const copyBtn = page.getByTestId('lekha-copy-btn');
    await copyBtn.click();
    await expect(copyBtn).toContainText('Copied');

    // Export dropdown keyboard navigation
    const exportBtn = page.getByTestId('lekha-export-btn');
    await exportBtn.click();
    await expect(page.getByTestId('lekha-export-dropdown')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('End');
    await page.keyboard.press('Home');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('lekha-export-dropdown')).toBeHidden();

    // Verify all 6 Export downloads
    const formats: Array<{ id: string; ext: string }> = [
      { id: 'docx', ext: '.docx' },
      { id: 'pdf', ext: '.pdf' },
      { id: 'json', ext: '.json' },
      { id: 'markdown', ext: '.md' },
      { id: 'html', ext: '.html' },
      { id: 'text', ext: '.txt' },
    ];
    for (const fmt of formats) {
      await exportBtn.click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId(`lekha-export-option-${fmt.id}`).click(),
      ]);
      expect(download.suggestedFilename().endsWith(fmt.ext)).toBe(true);
      const filePath = await download.path();
      expect(filePath).toBeTruthy();
      const stat = await fs.promises.stat(filePath!);
      expect(stat.size).toBeGreaterThan(0);
    }

    // ?compact=1 portal escapes clipped box
    const compactFrame = await openEditor(page, '/?compact=1');
    await compactFrame.locator('.ProseMirror').click();
    await page.keyboard.type('/');
    await expect(page.locator('[data-lekha-inline-menu-card]')).toBeVisible();
    const escaped = await page.evaluate(() => {
      const card = document.querySelector('[data-lekha-inline-menu-card]');
      const box = document.querySelector('[data-testid="demo-compact-card"]');
      return Boolean(card && box && !box.contains(card));
    });
    expect(escaped).toBe(true);

    // ?emptyMentions=1 shows empty state without leaking defaults
    const emptyFrame = await openEditor(page, '/?emptyMentions=1');
    await emptyFrame.locator('.ProseMirror').click();
    await page.keyboard.type('@alex');
    await expect(page.locator('[data-lekha-inline-menu-card]')).toContainText('No matching members');

    // Mobile 375x812 viewport has no horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileFrame = await openEditor(page, '/');
    await mobileFrame.locator('.ProseMirror').click();
    await page.keyboard.type('Mobile layout check');
    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    expect(overflow.scrollW).toBeLessThanOrEqual(overflow.innerW);
    await saveShot(page, 'pw-05-mobile.png');
  });

  test('9. Hide/Show toolbar icon, Ctrl+Shift+H shortcut, compact gati-style box, and 375px mobile', async ({
    page,
  }) => {
    const frame = await openEditor(page, '/');
    const toolbar = page.getByTestId('lekha-toolbar');
    const hideBtn = page.getByTestId('lekha-toolbar-hide-btn');
    const showBtn = page.getByTestId('lekha-toolbar-show-btn');
    const tooltip = page.getByTestId('lekha-tooltip');

    await expect(toolbar).toBeVisible();
    await expect(hideBtn).toBeVisible();
    await expect(showBtn).toBeHidden();

    // Hide button is pinned to the right edge of the toolbar
    const toolbarBox = await toolbar.boundingBox();
    const hideBox = await hideBtn.boundingBox();
    expect(toolbarBox).not.toBeNull();
    expect(hideBox).not.toBeNull();
    expect(toolbarBox!.x + toolbarBox!.width - (hideBox!.x + hideBox!.width)).toBeLessThanOrEqual(20);

    // Hover tooltip shows Hide toolbar + Ctrl+Shift+H
    await hideBtn.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Hide toolbar');
    await expect(tooltip).toContainText('Ctrl+Shift+H');
    await saveShot(page, 'pw-06-toolbar-hide-btn.png');

    // Measure iframe height before hide -> must grow after hide
    const iframe = page.locator('iframe');
    const beforeH = (await iframe.boundingBox())!.height;
    await hideBtn.click();
    await expect(toolbar).toBeHidden();
    await expect(showBtn).toBeVisible();
    await page.waitForTimeout(200);
    const afterH = (await iframe.boundingBox())!.height;
    expect(afterH).toBeGreaterThan(beforeH + 20);

    // Show icon tooltip shows Show toolbar + Ctrl+Shift+H
    await showBtn.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Show toolbar');
    await expect(tooltip).toContainText('Ctrl+Shift+H');
    await saveShot(page, 'pw-07-toolbar-hidden-light.png');

    // Dark mode while hidden
    await page.getByTestId('demo-theme-toggle').click();
    await page.waitForTimeout(250);
    await saveShot(page, 'pw-08-toolbar-hidden-dark.png');
    await page.getByTestId('demo-theme-toggle').click();
    await page.waitForTimeout(200);

    // Click Show button restores toolbar
    await showBtn.click();
    await expect(toolbar).toBeVisible();
    await expect(showBtn).toBeHidden();

    // Ctrl+Shift+H toggles from inside the TipTap iframe
    await frame.locator('.ProseMirror').click();
    await page.keyboard.press('Control+Shift+H');
    await expect(toolbar).toBeHidden();
    await expect(showBtn).toBeVisible();
    await page.keyboard.press('Control+Shift+H');
    await expect(toolbar).toBeVisible();
    await expect(showBtn).toBeHidden();

    // Compact gati-style composer (?compact=1): Show icon stays inside clipped card and typing works
    const compactFrame = await openEditor(page, '/?compact=1');
    await expect(hideBtn).toBeVisible();
    await hideBtn.click();
    await expect(toolbar).toBeHidden();
    await expect(showBtn).toBeVisible();
    const compactCardBox = await page.getByTestId('demo-compact-card').boundingBox();
    const compactShowBox = await showBtn.boundingBox();
    expect(compactCardBox).not.toBeNull();
    expect(compactShowBox).not.toBeNull();
    expect(compactShowBox!.x).toBeGreaterThanOrEqual(compactCardBox!.x);
    expect(compactShowBox!.y).toBeGreaterThanOrEqual(compactCardBox!.y);
    expect(compactShowBox!.x + compactShowBox!.width).toBeLessThanOrEqual(
      compactCardBox!.x + compactCardBox!.width
    );
    expect(compactShowBox!.y + compactShowBox!.height).toBeLessThanOrEqual(
      compactCardBox!.y + compactCardBox!.height
    );
    await compactFrame.locator('.ProseMirror').click();
    await page.keyboard.type('Compact writing space!');
    await expect(compactFrame.locator('.ProseMirror')).toContainText('Compact writing space!');
    await saveShot(page, 'pw-09-toolbar-hidden-compact.png');
    await showBtn.click();
    await expect(toolbar).toBeVisible();

    // Mobile 375x812: hiding toolbar has no horizontal overflow and Show icon stays below header
    await page.setViewportSize({ width: 375, height: 812 });
    await openEditor(page, '/');
    await expect(hideBtn).toBeVisible();
    await hideBtn.click();
    await expect(toolbar).toBeHidden();
    await expect(showBtn).toBeVisible();
    const mobileHeaderBox = await page.getByTestId('lekha-header-bar').boundingBox();
    const mobileShowBox = await showBtn.boundingBox();
    expect(mobileHeaderBox).not.toBeNull();
    expect(mobileShowBox).not.toBeNull();
    expect(mobileShowBox!.y).toBeGreaterThanOrEqual(mobileHeaderBox!.y + mobileHeaderBox!.height);
    const mobileOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    expect(mobileOverflow.scrollW).toBeLessThanOrEqual(mobileOverflow.innerW);
  });
});
