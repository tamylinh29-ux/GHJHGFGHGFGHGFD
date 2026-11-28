/* AI Wrapper — phần "Vỏ". Không hard-code logic AI: mọi suy luận đến từ API key người dùng nhập. */

const $ = (id) => document.getElementById(id);
const MAX_REVIEW_LOOPS = 3;

// ---------- LƯU TRỮ CỤC BỘ ----------
const Store = {
  settings() {
    return JSON.parse(localStorage.getItem('aiw_settings') || '{}');
  },
  saveSettings(s) {
    localStorage.setItem('aiw_settings', JSON.stringify(s));
  },
  sessions() {
    return JSON.parse(localStorage.getItem('aiw_sessions') || '[]');
  },
  saveSessions(list) {
    localStorage.setItem('aiw_sessions', JSON.stringify(list));
  },
};

let sessions = Store.sessions();
let currentId = sessions[0]?.id || null;
if (!currentId) newSession();

function newSession() {
  const s = { id: Date.now().toString(), title: 'Phiên mới', messages: [] };
  sessions.unshift(s);
  currentId = s.id;
  Store.saveSessions(sessions);
  renderSessions();
  renderChat();
}

function currentSession() {
  return sessions.find((s) => s.id === currentId);
}

function renderSessions() {
  $('sessionList').innerHTML = sessions
    .map(
      (s) => `<button data-id="${s.id}" class="w-full text-left px-2 py-1.5 rounded-lg hover:bg-white/10 ${s.id === currentId ? 'bg-white/10' : ''}">${s.title}</button>`
    )
    .join('');
  $('sessionList').querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', () => {
      currentId = b.dataset.id;
      renderSessions();
      renderChat();
    })
  );
}

function renderChat() {
  const s = currentSession();
  $('chatLog').innerHTML = s.messages
    .map((m) => bubble(m))
    .join('');
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}

function bubble(m) {
  const isUser = m.role === 'user';
  const copyBtn = !isUser
    ? `<button onclick="navigator.clipboard.writeText(this.dataset.text)" data-text="${escapeAttr(m.content)}" class="text-[10px] mt-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20">Copy</button>`
    : '';
  return `<div class="flex ${isUser ? 'justify-end' : 'justify-start'}">
    <div class="max-w-[85%] rounded-xl px-3 py-2 ${isUser ? 'bg-indigo-500/80' : 'bg-white/10'}">
      <pre class="whitespace-pre-wrap font-sans">${escapeHtml(m.content)}</pre>
      ${copyBtn}
    </div></div>`;
}

function escapeHtml(t) {
  return (t || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
function escapeAttr(t) {
  return escapeHtml(t).replace(/"/g, '&quot;');
}

function log(msg) {
  const el = document.createElement('div');
  el.textContent = msg;
  $('monitorLog').appendChild(el);
  $('monitorLog').scrollTop = $('monitorLog').scrollHeight;
}

// ---------- GỌI API THEO TỪNG NHÀ CUNG CẤP ----------
async function callModel({ provider, model, key }, systemPrompt, userText) {
  if (!key) throw new Error('Thiếu API Key cho vai trò này. Mở Cài đặt để nhập.');

  if (provider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-4-6',
        max_tokens: 1500,
        system: systemPrompt,
        messages: [{ role: 'user', content: userText }],
      }),
    });
    if (!r.ok) throw new Error('Anthropic lỗi: ' + (await r.text()));
    const d = await r.json();
    return d.content.map((c) => c.text || '').join('\n');
  }

  if (provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: model || 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userText },
        ],
      }),
    });
    if (!r.ok) throw new Error('OpenAI lỗi (có thể do CORS khi gọi trực tiếp từ trình duyệt): ' + (await r.text()));
    const d = await r.json();
    return d.choices[0].message.content;
  }

  if (provider === 'gemini') {
    const m = model || 'gemini-2.0-flash';
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: userText }] }],
        }),
      }
    );
    if (!r.ok) throw new Error('Gemini lỗi: ' + (await r.text()));
    const d = await r.json();
    return d.candidates[0].content.parts[0].text;
  }

  throw new Error('Nhà cung cấp không hợp lệ');
}

// ---------- VÒNG LẶP 2 AI: THỰC THI + GIÁM SÁT ----------
const EXEC_SYS = 'Bạn là AI Chính (Executor). Thực hiện đúng yêu cầu người dùng. Chỉ trả về nội dung/kết quả, không giải thích thừa.';
const REVIEW_SYS = `Bạn là AI Giám Sát (Reviewer). Kiểm tra kết quả của AI Chính so với yêu cầu gốc.
Nếu ĐẠT: trả lời đúng một dòng "OK".
Nếu CHƯA ĐẠT: trả lời bắt đầu bằng "SỬA:" kèm mô tả ngắn gọn lỗi cần AI Chính sửa.`;

async function runDualAgent(userText) {
  const s = Store.settings();
  const execCfg = { provider: s.execProvider, model: s.execModel, key: s.execKey };
  const revCfg = { provider: s.revProvider, model: s.revModel, key: s.revKey };

  log('▶ Đang tạo (Executor)...');
  let output = await callModel(execCfg, EXEC_SYS, userText);

  for (let i = 1; i <= MAX_REVIEW_LOOPS; i++) {
    log(`▶ Vòng ${i}: Đang kiểm tra (Reviewer)...`);
    const verdict = await callModel(
      revCfg,
      REVIEW_SYS,
      `Yêu cầu gốc:\n${userText}\n\nKết quả của AI Chính:\n${output}`
    );
    if (verdict.trim().toUpperCase().startsWith('OK')) {
      log('✔ Hoàn tất — đạt chuẩn.');
      return output;
    }
    log(`✖ Phát hiện lỗi: ${verdict.slice(0, 140)}`);
    log('▶ Đang tự sửa (Executor)...');
    output = await callModel(
      execCfg,
      EXEC_SYS,
      `Yêu cầu gốc:\n${userText}\n\nKết quả trước đó:\n${output}\n\nPhản hồi của giám sát:\n${verdict}\n\nHãy sửa lại cho đúng.`
    );
  }
  log('⚠ Đạt giới hạn 3 vòng sửa — trả kết quả hiện tại.');
  return output;
}

// ---------- SỰ KIỆN GIAO DIỆN ----------
$('btnNewChat').addEventListener('click', newSession);

$('btnSettings').addEventListener('click', () => {
  const s = Store.settings();
  $('execProvider').value = s.execProvider || 'anthropic';
  $('execModel').value = s.execModel || '';
  $('execKey').value = s.execKey || '';
  $('revProvider').value = s.revProvider || 'anthropic';
  $('revModel').value = s.revModel || '';
  $('revKey').value = s.revKey || '';
  $('settingsModal').classList.remove('hidden');
});
$('btnCloseSettings').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
$('btnSaveSettings').addEventListener('click', () => {
  Store.saveSettings({
    execProvider: $('execProvider').value,
    execModel: $('execModel').value.trim(),
    execKey: $('execKey').value.trim(),
    revProvider: $('revProvider').value,
    revModel: $('revModel').value.trim(),
    revKey: $('revKey').value.trim(),
  });
  $('settingsModal').classList.add('hidden');
});

async function send() {
  const text = $('inputBox').value.trim();
  if (!text) return;
  $('inputBox').value = '';
  const s = currentSession();
  s.messages.push({ role: 'user', content: text });
  if (s.title === 'Phiên mới') s.title = text.slice(0, 24);
  renderChat();
  renderSessions();
  Store.saveSessions(sessions);

  $('monitorLog').innerHTML = '';
  try {
    const result = await runDualAgent(text);
    s.messages.push({ role: 'assistant', content: result });
  } catch (e) {
    s.messages.push({ role: 'assistant', content: 'Lỗi: ' + e.message });
    log('⚠ ' + e.message);
  }
  Store.saveSessions(sessions);
  renderChat();
}
$('btnSend').addEventListener('click', send);
$('inputBox').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    send();
  }
});

renderSessions();
renderChat();

// ---------- CẦU NỐI HỆ THỐNG (Local OS Bridge qua WebSocket) ----------
let bridgeWs = null;
let bridgePending = [];

function connectBridge() {
  try {
    bridgeWs = new WebSocket('ws://127.0.0.1:8765');
  } catch (e) {
    return;
  }
  bridgeWs.onopen = () => {
    $('bridgeStatus').textContent = 'Online';
    $('bridgeStatus').className = 'px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300';
    log('✔ Đã kết nối Cầu nối Hệ thống (bridge.py).');
  };
  bridgeWs.onclose = () => {
    $('bridgeStatus').textContent = 'Offline';
    $('bridgeStatus').className = 'px-2 py-0.5 rounded-full bg-red-500/30 text-red-300';
  };
  bridgeWs.onerror = () => {};
  bridgeWs.onmessage = (ev) => {
    const data = JSON.parse(ev.data);
    const cb = bridgePending.shift();
    if (cb) cb(data);
  };
}

function bridgeSend(payload) {
  return new Promise((resolve) => {
    if (!bridgeWs || bridgeWs.readyState !== WebSocket.OPEN) {
      resolve({ ok: false, error: 'Chưa kết nối Cầu nối Hệ thống. Hãy chạy: python bridge/bridge.py trên máy bạn.' });
      return;
    }
    bridgePending.push(resolve);
    bridgeWs.send(JSON.stringify(payload));
  });
}

connectBridge();
setInterval(() => {
  if (!bridgeWs || bridgeWs.readyState === WebSocket.CLOSED) connectBridge();
}, 4000);

$('btnKillSwitch').addEventListener('click', () => {
  if (bridgeWs) bridgeWs.close();
  log('⏻ Kill Switch: đã ngắt kết nối với Cầu nối Hệ thống.');
});

$('btnScreenshot').addEventListener('click', async () => {
  log('📷 Đang chụp màn hình...');
  const r = await bridgeSend({ action: 'screenshot' });
  if (r.ok) {
    $('bridgeShot').src = 'data:image/png;base64,' + r.image;
    $('bridgeShot').classList.remove('hidden');
    log('✔ Đã nhận ảnh màn hình.');
  } else {
    log('✖ ' + r.error);
  }
});

$('btnRunCmd').addEventListener('click', async () => {
  const cmd = $('cmdInput').value.trim();
  if (!cmd) return;
  log('▶ Chạy lệnh: ' + cmd);
  const r = await bridgeSend({ action: 'run_command', command: cmd });
  if (r.ok) {
    log('✔ stdout: ' + (r.stdout || '').slice(0, 300));
    if (r.stderr) log('⚠ stderr: ' + r.stderr.slice(0, 300));
  } else {
    log('✖ ' + r.error);
  }
});

// ---------- CHẾ ĐỘ TỰ ĐỘNG ĐIỀU KHIỂN MÁY (AI tự xem màn hình & tự thao tác) ----------
const AUTO_SYS = `Bạn dieu khien mot may tinh qua anh chup man hinh duoc gui kem.
CHI tra ve DUY NHAT mot doi tuong JSON, khong them chu nao khac, dung dinh dang:
{"thought":"ngan gon","action":"mouse_click|type_text|key_combo|run_command|wait|done",
 "x":0,"y":0,"text":"","keys":["ctrl","s"],"command":"",
 "risky":false,"message":""}
- "risky":true neu hanh dong co the gay hai, khong the hoan tac, hoac la lenh he thong/xoa du lieu.
- Dung action "done" kem "message" khi nhiem vu hoan tat hoac khong the tiep tuc.`;

let autoRunning = false;
const AUTO_MAX_STEPS = 20;

async function callVision(cfg, systemPrompt, userText, imageB64) {
  if (!cfg.key) throw new Error('Thiếu API Key cho AI Chính. Mở Cài đặt để nhập.');
  if (cfg.provider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: cfg.model || 'claude-sonnet-4-6',
        max_tokens: 500,
        system: systemPrompt,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: imageB64 } },
            { type: 'text', text: userText },
          ],
        }],
      }),
    });
    if (!r.ok) throw new Error('Anthropic lỗi: ' + (await r.text()));
    const d = await r.json();
    return d.content.map((c) => c.text || '').join('\n');
  }
  if (cfg.provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({
        model: cfg.model || 'gpt-4o',
        max_tokens: 500,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: [
            { type: 'image_url', image_url: { url: `data:image/png;base64,${imageB64}` } },
            { type: 'text', text: userText },
          ]},
        ],
      }),
    });
    if (!r.ok) throw new Error('OpenAI lỗi: ' + (await r.text()));
    const d = await r.json();
    return d.choices[0].message.content;
  }
  if (cfg.provider === 'gemini') {
    const m = cfg.model || 'gemini-2.0-flash';
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${cfg.key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [
            { inline_data: { mime_type: 'image/png', data: imageB64 } },
            { text: userText },
          ]}],
        }),
      }
    );
    if (!r.ok) throw new Error('Gemini lỗi: ' + (await r.text()));
    const d = await r.json();
    return d.candidates[0].content.parts[0].text;
  }
  throw new Error('Nhà cung cấp không hợp lệ');
}

function parseAction(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI không trả về JSON hợp lệ: ' + text.slice(0, 200));
  return JSON.parse(m[0]);
}

async function autoLoop(task) {
  const s = Store.settings();
  const execCfg = { provider: s.execProvider, model: s.execModel, key: s.execKey };
  const history = [];

  for (let step = 1; step <= AUTO_MAX_STEPS && autoRunning; step++) {
    log(`🖥 Bước ${step}: đang chụp màn hình...`);
    const shot = await bridgeSend({ action: 'screenshot' });
    if (!shot.ok) {
      log('✖ ' + shot.error);
      break;
    }
    $('bridgeShot').src = 'data:image/png;base64,' + shot.image;
    $('bridgeShot').classList.remove('hidden');

    let a;
    try {
      const prompt = `Nhiệm vụ: ${task}\nCác bước đã làm: ${JSON.stringify(history.slice(-6))}\nChọn hành động tiếp theo.`;
      a = parseAction(await callVision(execCfg, AUTO_SYS, prompt, shot.image));
    } catch (e) {
      log('✖ ' + e.message);
      break;
    }

    log(`🤖 ${a.thought || ''} → ${a.action}`);

    if (a.action === 'done') {
      log('✔ Hoàn tất: ' + (a.message || ''));
      break;
    }

    if (a.risky) {
      const allow = window.confirm(`AI muốn thực hiện hành động CÓ RỦI RO:\n${JSON.stringify(a)}\n\nCho phép?`);
      if (!allow) {
        history.push('người dùng từ chối hành động rủi ro');
        log('⏸ Người dùng từ chối hành động rủi ro.');
        continue;
      }
    }

    let r;
    if (a.action === 'mouse_click') r = await bridgeSend({ action: 'mouse_click', x: a.x, y: a.y });
    else if (a.action === 'type_text') r = await bridgeSend({ action: 'type_text', text: a.text });
    else if (a.action === 'key_combo') r = await bridgeSend({ action: 'key_combo', keys: a.keys });
    else if (a.action === 'run_command') r = await bridgeSend({ action: 'run_command', command: a.command });
    else if (a.action === 'wait') { await new Promise((res) => setTimeout(res, 1500)); r = { ok: true }; }
    else { log('✖ Hành động không hỗ trợ: ' + a.action); continue; }

    if (!r.ok) log('✖ ' + r.error);
    history.push(`${a.action} ${JSON.stringify({ x: a.x, y: a.y, text: a.text, keys: a.keys, command: a.command })}`);
    await new Promise((res) => setTimeout(res, 700));
  }
  autoRunning = false;
  log('⏹ Chế độ tự động đã dừng.');
}

$('btnAutoStart').addEventListener('click', () => {
  const task = $('autoTask').value.trim();
  if (!task) return;
  if (!bridgeWs || bridgeWs.readyState !== WebSocket.OPEN) {
    log('✖ Chưa kết nối Cầu nối Hệ thống. Hãy chạy python bridge/bridge.py trên máy bạn.');
    return;
  }
  autoRunning = true;
  log('▶ Bắt đầu chế độ tự động: ' + task);
  autoLoop(task);
});

$('btnAutoStop').addEventListener('click', () => {
  autoRunning = false;
  log('■ Đã gửi lệnh dừng chế độ tự động.');
});
