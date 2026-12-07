// 중국 식당 QR 메뉴를 읽고 주문 카드를 작성하는 모바일 웹 앱
import jsQR from 'jsqr';
import { createWorker, OEM } from 'tesseract.js';
import './style.css';

const appBase = new URL(import.meta.env.BASE_URL, window.location.href);

const dishes = [
  { id: 'soup-dumplings', zh: '小笼包', ko: '샤오롱바오', detail: '돼지고기 소가 든 육즙 만두', price: 18, flags: ['돼지고기'] },
  { id: 'kung-pao', zh: '宫保鸡丁', ko: '궁바오지딩', detail: '닭고기와 땅콩을 볶은 요리', price: 38, flags: ['땅콩', '약간 매움'] },
  { id: 'mapo-tofu', zh: '麻婆豆腐', ko: '마파두부', detail: '두부와 다진 고추 소스', price: 28, flags: ['매움', '돼지고기 포함 가능'] },
  { id: 'egg-rice', zh: '蛋炒饭', ko: '계란 볶음밥', detail: '달걀을 넣은 볶음밥', price: 16, flags: ['달걀'] },
  { id: 'hot-sour-soup', zh: '酸辣汤', ko: '산라탕', detail: '새콤하고 매콤한 수프', price: 15, flags: ['매움'] },
  { id: 'tomato-egg', zh: '西红柿炒鸡蛋', ko: '토마토 달걀 볶음', detail: '토마토와 달걀을 볶은 가정식', price: 20, flags: ['달걀'] },
  { id: 'steamed-fish', zh: '清蒸鲈鱼', ko: '찐 농어', detail: '간장 소스를 곁들인 생선찜', price: 58, flags: ['생선'] },
  { id: 'milk-tea', zh: '奶茶', ko: '밀크티', detail: '우유와 차를 섞은 음료', price: 15, flags: ['유제품'] },
];

const state = {
  page: 'home',
  cart: readCart(),
  stream: null,
  scanTimer: 0,
  cameraSession: 0,
  worker: null,
  selectedQr: '',
  notice: '',
  ocrText: '',
  matchedIds: [],
  loading: false,
};

const icons = {
  scan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H5a1 1 0 0 0-1 1v3m12-4h3a1 1 0 0 1 1 1v3M4 16v3a1 1 0 0 0 1 1h3m12-4v3a1 1 0 0 1-1 1h-3M8 8h8v8H8z"/></svg>',
  plate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 18 0A9 9 0 0 0 3 12Zm4.5 0a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0Z"/></svg>',
  guide: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18V5m0 13c-2-2-4-2-7-2V5c3 0 5 0 7 2m0 11c2-2 4-2 7-2V5c-3 0-5 0-7 2"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
};

document.querySelector('#app').addEventListener('click', handleClick);
document.querySelector('#app').addEventListener('change', handleChange);
render();

function readCart() {
  try { return JSON.parse(localStorage.getItem('qrhan-cart') || '{}'); }
  catch { return {}; }
}

function saveCart() {
  localStorage.setItem('qrhan-cart', JSON.stringify(state.cart));
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function totalItems() {
  return Object.values(state.cart).reduce((sum, quantity) => sum + quantity, 0);
}

function totalPrice() {
  return dishes.reduce((sum, dish) => sum + dish.price * (state.cart[dish.id] || 0), 0);
}

function header() {
  return `<header class="topbar"><a class="brand" href="#home" data-action="home" aria-label="QR 한끼 홈"><span class="brand-mark">${icons.scan}</span><span>QR 한끼</span></a><button class="language" data-action="language">中文 <span>→</span> 한국어</button></header>`;
}

function nav() {
  return `<nav class="bottom-nav" aria-label="주요 메뉴">
    <button class="nav-item ${['home', 'camera', 'qr'].includes(state.page) ? 'active' : ''}" data-action="home">${icons.scan}<span>스캔</span></button>
    <button class="nav-item ${state.page === 'menu' || state.page === 'order' ? 'active' : ''}" data-action="menu">${icons.plate}<span>주문</span>${totalItems() ? `<b>${totalItems()}</b>` : ''}</button>
    <button class="nav-item ${state.page === 'guide' ? 'active' : ''}" data-action="guide">${icons.guide}<span>도움말</span></button>
  </nav>`;
}

function dishRow(dish) {
  const quantity = state.cart[dish.id] || 0;
  return `<article class="dish-row">
    <div class="dish-copy"><h3>${esc(dish.ko)}</h3><p class="dish-original">${esc(dish.zh)}</p><p class="dish-detail">${esc(dish.detail)}</p><div class="dish-flags">${dish.flags.map((flag) => `<span>${esc(flag)}</span>`).join('')}</div></div>
    <div class="dish-buy"><strong>¥${dish.price}</strong>${quantity ? `<div class="stepper"><button data-action="remove" data-id="${dish.id}" aria-label="${esc(dish.ko)} 한 개 줄이기">${icons.minus}</button><span>${quantity}</span><button data-action="add" data-id="${dish.id}" aria-label="${esc(dish.ko)} 한 개 추가">${icons.plus}</button></div>` : `<button class="add-button" data-action="add" data-id="${dish.id}" aria-label="${esc(dish.ko)} 담기">${icons.plus}<span>담기</span></button>`}</div>
  </article>`;
}

function homePage() {
  return `<main class="screen home-screen">
    <section class="intro"><p class="intro-kicker">중국 식당에서 바로 쓰는 주문 도우미</p><h1>메뉴는 한국어로.<br><span>주문은 중국어로.</span></h1><p class="intro-copy">QR을 읽고 메뉴를 고르면<br>직원에게 보여줄 주문 카드를 만들어요.</p></section>
    <button class="scan-card" data-action="camera"><span class="scan-symbol">${icons.scan}</span><span class="scan-card-copy"><strong>식당 QR 스캔하기</strong><small>웹 메뉴를 열거나 QR 종류를 확인해요</small></span><span class="scan-card-mark">↗</span></button>
    <div class="or-line"><span>카메라가 어려우면</span></div>
    <button class="quiet-action" data-action="upload-qr">QR 사진 가져오기 <span>＋</span></button>
    <input id="qr-image" class="visually-hidden" type="file" accept="image/*" />
    <button class="quiet-action" data-action="upload-home-menu">WeChat 메뉴 캡처 가져오기 <span>＋</span></button>
    <input id="menu-image" class="visually-hidden" type="file" accept="image/*" />
    <section class="try-menu"><div><p class="section-tag">먼저 둘러보기</p><h2>샤오만 가정식</h2><p>주문 흐름을 샘플 메뉴로 확인해 보세요.</p></div><button class="sample-link" data-action="menu">메뉴 보기 <span>↗</span></button></section>
    <aside class="limit-note"><span class="note-icon">i</span><p>WeChat 미니프로그램은 이 웹앱 안에서 열 수 없어요. 그 경우 메뉴 화면을 캡처해 가져오거나 WeChat의 번역 기능을 사용하세요.</p></aside>
  </main>`;
}

function cameraPage() {
  return `<main class="screen camera-screen"><div class="page-heading"><button class="back-button" data-action="home">${icons.close}<span class="sr-only">닫기</span></button><div><p class="section-tag">카메라 스캔</p><h1>QR에 맞춰주세요</h1></div></div><div class="camera-frame"><video id="camera-video" playsinline muted></video><div class="scan-corners"><i></i><i></i><i></i><i></i></div><span class="camera-sweep"></span></div><p id="camera-status" class="camera-status">카메라 권한을 요청하고 있어요.</p><button class="quiet-action" data-action="upload-qr">QR 이미지를 선택할게요 <span>＋</span></button><input id="qr-image" class="visually-hidden" type="file" accept="image/*" /></main>`;
}

function qrPage() {
  const target = state.selectedQr;
  let display = target;
  try { if (/^https?:/i.test(target)) display = new URL(target).hostname; } catch { /* Show the raw QR value below. */ }
  const isWechat = /^(?:weixin|wxp|alipays?):/i.test(target) || /^https?:\/\/(?:[\w-]+\.)*(?:weixin\.qq\.com|alipay\.com)(?:\/|$)/i.test(target);
  const isWeb = !isWechat && /^https?:\/\//i.test(target);
  return `<main class="screen result-screen"><div class="page-heading"><button class="back-button" data-action="home">${icons.close}<span class="sr-only">닫기</span></button><div><p class="section-tag">QR 읽기 완료</p><h1>${isWeb ? '웹 메뉴 링크를 찾았어요' : isWechat ? 'WeChat/Alipay QR이에요' : '앱에서 여는 QR이에요'}</h1></div></div>
    <div class="ticket qr-ticket"><span class="ticket-label">QR에 담긴 주소</span><strong>${esc(display)}</strong><code>${esc(target.slice(0, 160))}</code></div>
    ${isWeb ? `<p class="helper-copy">외부 메뉴는 각 사이트의 접근 정책 때문에 바로 가져오거나 번역하지 못할 수 있어요. 직접 열거나 메뉴 화면을 캡처해 가져와 주세요.</p><a class="primary-button" href="${esc(target)}" target="_blank" rel="noopener noreferrer">웹 메뉴 열기 <span>↗</span></a>` : `<p class="helper-copy">이 QR은 WeChat이나 Alipay 안에서 열리는 주문 화면으로 보여요. 이 웹앱은 그 안에 덮어쓸 수 없으니, 해당 앱에서 연 뒤 화면을 캡처해 가져오세요.</p><button class="primary-button" data-action="open-app-link">QR 열기 <span>↗</span></button>`}
    <button class="secondary-button" data-action="upload-menu">메뉴 화면 캡처 가져오기 <span>＋</span></button><input id="menu-image" class="visually-hidden" type="file" accept="image/*" />
    <button class="text-button" data-action="menu">샘플 메뉴로 주문해 보기</button></main>`;
}

function menuPage() {
  const orderedDishes = state.matchedIds.length ? [...dishes].sort((a, b) => Number(state.matchedIds.includes(b.id)) - Number(state.matchedIds.includes(a.id))) : dishes;
  const menu = orderedDishes.map(dishRow).join('');
  return `<main class="screen menu-screen"><div class="menu-title"><div><p class="section-tag">예시 메뉴 · 上海</p><h1>샤오만 가정식</h1><p class="menu-subtitle">小满家常菜 <span>·</span> 한국어 도움말과 원문</p></div><button class="capture-button" data-action="upload-menu" aria-label="메뉴 캡처 가져오기">${icons.scan}</button><input id="menu-image" class="visually-hidden" type="file" accept="image/*" /></div>
    <div class="notice-strip">${esc(state.notice || '샘플 메뉴예요. 실제 가격과 재료는 식당에 확인하세요.')}</div><section class="dish-list" aria-label="메뉴 목록">${menu}</section>
    <footer class="menu-footer"><div><span>담은 메뉴 ${totalItems()}개</span><strong>¥${totalPrice()}</strong></div><button class="primary-button" data-action="order" ${totalItems() ? '' : 'disabled'}>중국어 주문 카드 보기 <span>↗</span></button></footer></main>`;
}

function ocrPage() {
  return `<main class="screen result-screen"><div class="page-heading"><button class="back-button" data-action="home">${icons.close}<span class="sr-only">닫기</span></button><div><p class="section-tag">사진 글자 읽기</p><h1>메뉴 원문을 찾았어요</h1></div></div><p class="helper-copy">현재 번역 사전에서 찾지 못한 문장이에요. 내용을 확인하고 번역 앱에 붙여 넣을 수 있도록 원문을 복사해 주세요.</p><pre class="ocr-result">${esc(state.ocrText)}</pre><button class="primary-button" data-action="copy-ocr">중국어 원문 복사 <span>⧉</span></button><button class="secondary-button" data-action="menu">샘플 메뉴에서 고르기</button></main>`;
}

function orderPage() {
  const ordered = dishes.filter((dish) => state.cart[dish.id]);
  const summary = ordered.map((dish) => `${dish.zh} × ${state.cart[dish.id]}`).join('，');
  const lines = ordered.map((dish) => `<div class="order-line"><span><b>${esc(dish.zh)}</b><small>${esc(dish.ko)}</small></span><span>× ${state.cart[dish.id]} <strong>¥${dish.price * state.cart[dish.id]}</strong></span></div>`).join('');
  return `<main class="screen order-screen"><div class="page-heading"><button class="back-button" data-action="menu">${icons.close}<span class="sr-only">메뉴로</span></button><div><p class="section-tag">직원에게 보여주세요</p><h1>주문 카드</h1></div></div><article class="order-ticket"><div class="ticket-top"><span>오늘의 주문</span><b>点单</b></div><div class="order-lines">${lines || '<p>고른 메뉴가 없어요.</p>'}</div><div class="total-line"><span>예상 합계</span><strong>¥${totalPrice()}</strong></div><p class="price-caveat">실제 결제 금액은 세금·서비스 비용에 따라 달라질 수 있어요.</p></article><section class="request-note"><p class="section-tag">요청 문장</p><button data-action="note" data-note="少辣，谢谢。">덜 맵게 해주세요 <span>少辣，谢谢。</span></button><button data-action="note" data-note="不要花生，谢谢。">땅콩은 빼주세요 <span>不要花生，谢谢。</span></button><button data-action="note" data-note="我对花生过敏，请不要放花生。">땅콩 알레르기가 있어요 <span>我对花生过敏，请不要放花生。</span></button></section><div class="order-actions"><button class="primary-button" data-action="copy-order">중국어 주문 복사 <span>⧉</span></button><button class="secondary-button" data-action="show-order">직원에게 보여주기</button></div>${state.notice ? `<p class="inline-notice" role="status">${esc(state.notice)}</p>` : ''}<p class="safety-note">주문이 전송되지는 않아요. 내용을 확인한 뒤 원래 주문 화면이나 직원에게 직접 보여주세요.</p></main>`;
}

function guidePage() {
  return `<main class="screen guide-screen"><div class="page-heading"><div><p class="section-tag">여행 중 도움말</p><h1>QR 주문, 이렇게 써요</h1></div></div><section class="guide-step"><span class="step-stamp">1</span><div><h2>QR을 이 앱으로 스캔</h2><p>웹 주소면 주소를 확인하고 열 수 있어요. WeChat/Alipay 미니프로그램이면 해당 앱에서 여세요.</p></div></section><section class="guide-step"><span class="step-stamp">2</span><div><h2>번역이 안 되는 화면 캡처</h2><p>열린 메뉴를 캡처해서 가져오면 기기 안에서 중국어 글자를 읽어요. 캡처는 서버로 전송하거나 저장하지 않아요.</p></div></section><section class="guide-step"><span class="step-stamp">3</span><div><h2>메뉴를 고르고 주문 카드 만들기</h2><p>음식과 수량을 고른 뒤 중국어를 직원에게 보여주세요. 가격과 알레르기 정보는 꼭 원문 및 직원과 대조하세요.</p></div></section><aside class="limit-note"><span class="note-icon">!</span><p>현재는 샘플 메뉴와 일부 메뉴 단어를 안내해요. OCR만으로 모든 문장의 번역 정확성을 보장하지 않으며, 주문·결제도 대신하지 않아요.</p></aside></main>`;
}

function render() {
  const pages = { home: homePage, camera: cameraPage, qr: qrPage, menu: menuPage, order: orderPage, guide: guidePage, ocr: ocrPage };
  const app = document.querySelector('#app');
  app.innerHTML = `${header()}${(pages[state.page] || homePage)()}${nav()}<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  if (state.page === 'camera') startCamera();
}

function navigate(page) {
  stopCamera();
  state.notice = '';
  state.page = page;
  render();
  window.scrollTo(0, 0);
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('visible');
  window.setTimeout(() => toast.classList.remove('visible'), 2500);
}

async function startCamera() {
  const video = document.querySelector('#camera-video');
  const status = document.querySelector('#camera-status');
  if (!video || !navigator.mediaDevices?.getUserMedia) {
    status.textContent = '이 브라우저에서는 카메라를 열 수 없어요. QR 사진을 선택해 주세요.';
    return;
  }
  const session = ++state.cameraSession;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (state.page !== 'camera' || session !== state.cameraSession) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    state.stream = stream;
    video.srcObject = stream;
    await video.play();
    if (state.page !== 'camera' || session !== state.cameraSession) return;
    status.textContent = 'QR을 화면 가운데 맞춰주세요.';
    scanVideo(video, status, session);
  } catch {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (state.stream === stream) state.stream = null;
    if (session !== state.cameraSession) return;
    window.clearTimeout(state.scanTimer);
    status.textContent = '카메라 권한을 열지 못했어요. 사진을 선택하거나 브라우저 권한을 확인해 주세요.';
  }
}

function scanVideo(video, status, session) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const read = () => {
    if (state.page !== 'camera' || !state.stream || session !== state.cameraSession) return;
    if (!ctx || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      state.scanTimer = window.setTimeout(read, 200);
      return;
    }
    const scale = Math.min(1, 1280 / video.videoWidth);
    canvas.width = Math.floor(video.videoWidth * scale);
    canvas.height = Math.floor(video.videoHeight * scale);
    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
      if (result?.data) {
        state.selectedQr = result.data;
        navigate('qr');
        return;
      }
      status.textContent = 'QR을 찾고 있어요. QR 전체를 화면에 비추고 잠시 기다려 주세요.';
    } catch {
      status.textContent = '카메라 화면을 읽지 못했어요. QR 사진을 선택해 주세요.';
    }
    state.scanTimer = window.setTimeout(read, 250);
  };
  read();
}

function stopCamera() {
  state.cameraSession += 1;
  window.clearTimeout(state.scanTimer);
  state.stream?.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

async function readQrImage(file) {
  if (!file) return;
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const scale = Math.min(1, 1400 / bitmap.width);
    canvas.width = Math.floor(bitmap.width * scale);
    canvas.height = Math.floor(bitmap.height * scale);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
    if (!result?.data) { showToast('사진에서 QR을 찾지 못했어요.'); return; }
    state.selectedQr = result.data;
    navigate('qr');
  } catch { showToast('이미지를 읽지 못했어요.'); }
}

async function readMenuImage(file) {
  if (!file) return;
  state.notice = '';
  state.ocrText = '';
  state.matchedIds = [];
  state.loading = true;
  render();
  showToast('중국어 글자를 읽고 있어요. 처음에는 시간이 걸릴 수 있어요.');
  try {
    if (!state.worker) state.worker = await createWorker('chi_sim', OEM.LSTM_ONLY, {
      gzip: true,
      langPath: new URL('tessdata/', appBase).toString(),
      workerPath: new URL('ocr/worker.min.js', appBase).toString(),
      corePath: new URL('ocr/tesseract-core-lstm.wasm.js', appBase).toString(),
    });
    const { data } = await state.worker.recognize(file);
    const text = data.text.trim();
    state.loading = false;
    render();
    if (!text) { showToast('글자를 찾지 못했어요. 밝고 선명한 메뉴를 찍어주세요.'); return; }
    const normalized = text.replace(/\s+/g, '');
    const matches = dishes.filter((dish) => normalized.includes(dish.zh));
    if (!matches.length) { state.ocrText = text; navigate('ocr'); return; }
    state.notice = `사진에서 ${matches.length}개 메뉴를 찾았어요. 원문을 확인하고 선택해 주세요.`;
    state.matchedIds = matches.map((dish) => dish.id);
    state.page = 'menu';
    render();
    showToast(state.notice);
  } catch {
    state.loading = false;
    render();
    showToast('중국어 글자를 읽지 못했어요. 앱을 새로 열어 다시 시도해 주세요.');
  }
}

function copyOrder() {
  const rows = dishes.filter((dish) => state.cart[dish.id]);
  const note = document.querySelector('[data-selected-note="true"]')?.dataset.note || '';
  const text = [`老板您好，我想点：`, ...rows.map((dish) => `${dish.zh} × ${state.cart[dish.id]}`), ...(note ? [note] : []), `谢谢！`].join('\n');
  if (!navigator.clipboard) { showToast('복사 권한이 없어요. 주문 카드를 보여주세요.'); return; }
  navigator.clipboard.writeText(text).then(() => showToast('중국어 주문을 복사했어요.')).catch(() => showToast('복사 권한이 없어요. 주문 카드를 보여주세요.'));
}

function showOrder() {
  const card = document.querySelector('.order-ticket');
  if (!card) return;
  card.classList.toggle('large-order');
  showToast(card.classList.contains('large-order') ? '화면을 직원에게 보여주세요.' : '주문 카드 크기를 줄였어요.');
}

function handleClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === 'home') navigate('home');
  if (action === 'camera') navigate('camera');
  if (action === 'menu') navigate('menu');
  if (action === 'order') navigate('order');
  if (action === 'guide') navigate('guide');
  if (action === 'upload-qr') document.querySelector('#qr-image')?.click();
  if (action === 'upload-menu' || action === 'upload-home-menu') document.querySelector('#menu-image')?.click();
  if (action === 'add' || action === 'remove') {
    state.cart[id] = Math.max(0, (state.cart[id] || 0) + (action === 'add' ? 1 : -1));
    if (!state.cart[id]) delete state.cart[id];
    saveCart(); render();
  }
  if (action === 'copy-order') copyOrder();
  if (action === 'show-order') showOrder();
  if (action === 'copy-ocr') {
    if (navigator.clipboard) navigator.clipboard.writeText(state.ocrText).then(() => showToast('중국어 원문을 복사했어요.')).catch(() => showToast('복사 권한을 확인해 주세요.'));
    else showToast('복사 권한이 없어요. 원문을 길게 눌러 선택해 주세요.');
  }
  if (action === 'note') {
    document.querySelectorAll('.request-note button').forEach((item) => item.removeAttribute('data-selected-note'));
    button.setAttribute('data-selected-note', 'true');
    showToast(`요청 문장을 추가했어요: ${button.dataset.note}`);
  }
  if (action === 'open-app-link') {
    if (/^(weixin|wxp|alipays?):/i.test(state.selectedQr)) window.location.href = state.selectedQr;
    else if (/^https?:\/\/(?:[\w-]+\.)*(?:weixin\.qq\.com|alipay\.com)(?:\/|$)/i.test(state.selectedQr)) window.location.href = state.selectedQr;
    else showToast('주소를 인식하지 못했어요. 원래 앱의 스캔 기능으로 다시 읽어주세요.');
  }
  if (action === 'language') showToast('한국어 화면은 현재 중국어 → 한국어를 도와줘요.');
}

function handleChange(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.files?.[0]) return;
  if (input.id === 'qr-image') readQrImage(input.files[0]);
  if (input.id === 'menu-image') readMenuImage(input.files[0]);
  input.value = '';
}

window.addEventListener('pagehide', stopCamera);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(new URL('sw.js', appBase).toString()).catch(() => {}));
}
