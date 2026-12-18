(function () {
  'use strict';

  const PHOTO_NAME_LIMIT = 140;
  const PHOTO_CAPTION_LIMIT = 64;
  const SUPABASE_URL = 'https://vsdruhuyavrnsivkzwzv.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZzZHJ1aHV5YXZybnNpdmt6d3p2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI1MDc3NzQsImV4cCI6MjA4ODA4Mzc3NH0.hW9_4qj6xt_JA2psZH9zlzPzv0dO8kO2WdyyJ-k00ok';

  const CJK = '"Kaiti SC",KaiTi,STKaiti,"Songti SC","Noto Serif CJK SC","Noto Serif SC",SimSun,"PingFang SC","Microsoft YaHei",serif';
  const palettes = [
    { light: '#fffdf4', shade: '#f0e3d0', ink: '#70263b', accent: '#a66e37', line: '#a7634f52', sprig: '#627865', berry: '#b44754', grain: '#ac79691c' },
    { light: '#ca455b', shade: '#94243d', ink: '#fff8e8', accent: '#ffdb9c', line: '#ffdfa56b', sprig: '#f9dfb3', berry: '#fff5d8', grain: '#ffedce25' },
    { light: '#fff0bf', shade: '#ebc469', ink: '#622d2b', accent: '#9d592b', line: '#b96b3954', sprig: '#947140', berry: '#ac4950', grain: '#ad603823' }
  ];
  const paletteSequence = [0, 1, 0, 2, 2, 0, 1, 2, 1, 0, 2, 0, 1, 0, 0, 2, 2, 1, 0, 2];

  function collectImages(value, list) {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach((item) => collectImages(item, list));
      return;
    }
    if (typeof value !== 'string') return;
    const text = value.trim();
    if (!text) return;
    if (text.startsWith('http') || text.startsWith('data:image')) {
      list.push(text);
      return;
    }
    try {
      collectImages(JSON.parse(text), list);
    } catch (_) { /* ignore */ }
  }

  function allImages(memory) {
    const list = [];
    collectImages(memory && memory.image_urls, list);
    return [...new Set(list)];
  }

  function clip(text, max) {
    const value = String(text || '').replace(/\s+/g, ' ').trim();
    const chars = Array.from(value);
    return chars.length <= max ? value : chars.slice(0, max).join('');
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const chars = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
    if (!chars.length) return [];
    const lines = [];
    let line = '';
    for (let i = 0; i < chars.length; i++) {
      const next = line + chars[i];
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = chars[i];
        if (lines.length === maxLines - 1) {
          let rest = chars.slice(i).join('');
          while (rest && ctx.measureText(rest + '…').width > maxWidth) rest = Array.from(rest).slice(0, -1).join('');
          lines.push(rest + (i + rest.length < chars.length ? '…' : ''));
          return lines;
        }
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function seeded(s) {
    return () => {
      s = Math.imul(1664525, s) + 1013904223 | 0;
      return (s >>> 0) / 4294967296;
    };
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img.naturalWidth ? img : null);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawMemoryCard(memory, index) {
    const W = 480, H = 620, RESOLUTION = 2;
    const palette = palettes[paletteSequence[index % paletteSequence.length]];
    const canvas = document.createElement('canvas');
    canvas.width = W * RESOLUTION;
    canvas.height = H * RESOLUTION;
    const c = canvas.getContext('2d');
    c.scale(RESOLUTION, RESOLUTION);

    const background = c.createLinearGradient(0, 12, W, H);
    background.addColorStop(0, palette.light);
    background.addColorStop(1, palette.shade);
    c.fillStyle = background;
    c.fillRect(0, 0, W, H);

    const r = seeded(index * 137 + 93);
    c.fillStyle = palette.grain;
    for (let i = 0; i < 360; i++) {
      c.beginPath();
      c.arc(r() * W, r() * H, 0.2 + 0.56 * r(), 0, Math.PI * 2);
      c.fill();
    }

    c.strokeStyle = palette.line;
    c.lineWidth = 0.7;
    c.strokeRect(13, 13, W - 26, H - 26);

    const dateLabel = memory.date_str || '';
    const title = clip(memory.title || '日常想念', 16);
    const body = memory.content || '这一天，也想把想念挂在树上。';

    c.fillStyle = palette.accent;
    c.textAlign = 'center';
    c.textBaseline = 'middle';

    c.font = '16px ' + CJK;
    if (dateLabel) c.fillText(dateLabel, W / 2, 78);
    c.font = '24px ' + CJK;
    c.fillText(title, W / 2, 128);
    c.strokeStyle = palette.line;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(W / 2 - 36, 162);
    c.lineTo(W / 2 + 36, 162);
    c.stroke();

    c.fillStyle = palette.ink;
    let fontSize = 30;
    c.font = '600 ' + fontSize + 'px ' + CJK;
    let lines = wrapLines(c, body, 392, 8);
    const widest = Math.max(...lines.map((line) => c.measureText(line).width), 1);
    if (widest > 392) {
      fontSize = Math.max(18, Math.floor(fontSize * 392 / widest));
      c.font = '600 ' + fontSize + 'px ' + CJK;
      lines = wrapLines(c, body, 392, 8);
    }
    const gap = fontSize * 1.36;
    const baseline = 330;
    lines.forEach((line, i) => c.fillText(line, W / 2, baseline + (i - (lines.length - 1) / 2) * gap));

    return canvas.toDataURL('image/jpeg', 0.86);
  }

  async function toPhoto(memory, index, imageSrc) {
    const title = clip(memory.title || '日常想念', PHOTO_NAME_LIMIT);
    const date = memory.date_str ? String(memory.date_str) : '';
    const name = clip([date, title].filter(Boolean).join(' · '), PHOTO_NAME_LIMIT);
    const caption = clip(memory.content || '', PHOTO_CAPTION_LIMIT);
    if (imageSrc) {
      const photo = await loadImage(imageSrc);
      if (photo) {
        const item = { src: imageSrc, name, w: photo.naturalWidth, h: photo.naturalHeight };
        if (caption) item.caption = caption;
        return item;
      }
    }
    const item = { src: drawMemoryCard(memory, index), name, w: 480, h: 620 };
    if (caption) item.caption = caption;
    return item;
  }

  function applyPhotos(photos) {
    window.__winterMemoryPhotos = photos;
    if (typeof window.applyWinterPhotos !== 'function') return false;
    window.applyWinterPhotos(photos);
    return Boolean(document.querySelector('#scene[data-engine], #scene[data-ready]'));
  }

  async function fetchMemories() {
    if (!window.supabase) return [];
    const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const pageSize = 1000;
    const all = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await client
        .from('memories')
        .select('title,content,image_urls,date_str,created_at')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);
      if (error) throw error;
      if (!data || !data.length) break;
      all.push(...data);
      if (data.length < pageSize) break;
    }
    return all;
  }

  async function start() {
    try {
      const memories = await fetchMemories();
      if (!memories.length) return;
      const jobs = [];
      memories.forEach((memory) => {
        const images = allImages(memory);
        if (images.length) images.forEach((src) => jobs.push({ memory, src }));
        else jobs.push({ memory, src: '' });
      });
      const photos = new Array(jobs.length);
      let cursor = 0;
      const workers = Array.from({ length: Math.min(6, jobs.length) }, async () => {
        while (cursor < jobs.length) {
          const index = cursor++;
          const job = jobs[index];
          photos[index] = await toPhoto(job.memory, index, job.src);
        }
      });
      await Promise.all(workers);
      if (applyPhotos(photos)) return;
      const started = Date.now();
      const timer = setInterval(() => {
        if (applyPhotos(photos) || Date.now() - started > 12000) clearInterval(timer);
      }, 240);
    } catch (err) {
      console.warn('未能把每日记录挂上圣诞树：', err);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
