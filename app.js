const WHATSAPP_NUMBER = '5521996006835';
const DEFAULT_MESSAGE = 'Ola! Vim pelo site da E4D Consultoria e gostaria de agendar um diagnostico.';
const EMAIL_ENDPOINT = 'send-email.php';
const SCRIPT_URLS = {
  lucide: 'https://unpkg.com/lucide@latest',
};

const loadedScripts = new Map();
let leadModalChannel = 'email';

function buildWhatsAppUrl(message = DEFAULT_MESSAGE) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

function loadScript(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);

  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    const promise = new Promise((resolve, reject) => {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', reject, { once: true });
    });
    loadedScripts.set(src, promise);
    return promise;
  }

  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });

  loadedScripts.set(src, promise);
  return promise;
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function initIcons() {
  if (window.lucide) {
    refreshIcons();
    return;
  }
  loadScript(SCRIPT_URLS.lucide).then(refreshIcons).catch(() => {});
}

function initGoogleTagManager() {
  const loadGtm = () => {
    if (loadGtm.done || !window.E4D_GTM_ID) return;
    loadGtm.done = true;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${window.E4D_GTM_ID}`;
    document.head.appendChild(script);
  };

  ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((eventName) => {
    window.addEventListener(eventName, loadGtm, { once: true, passive: true });
  });
  window.setTimeout(loadGtm, 2600);
}

function pushLeadEvent({ formName, channel, data = {}, requiredFields = [] }) {
  const isComplete = requiredFields.every((field) => data[field] && String(data[field]).trim());
  if (!isComplete) return;

  const payload = { formName, channel };
  if (typeof window.trackE4DLeadConversion === 'function') {
    window.trackE4DLeadConversion(payload);
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'formulario_enviado',
    conversion_action: 'lead_form_submit',
    form_name: formName,
    lead_channel: channel,
  });
}

function fetchWithTimeout(url, options = {}, timeout = 10000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => window.clearTimeout(timer));
}

async function submitLeadToEmail(data) {
  const payload = new FormData();
  Object.entries(data).forEach(([key, value]) => payload.append(key, value || ''));

  const response = await fetchWithTimeout(EMAIL_ENDPOINT, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: payload,
  });

  const responseText = await response.text();
  let json = {};
  try {
    json = responseText ? JSON.parse(responseText) : {};
  } catch {
    json = {};
  }

  if (response.ok && (json.success === true || json.success === 'true')) return json;
  throw new Error(json.message || json.detail || `HTTP ${response.status}`);
}

function setButtonState(button, state, originalHTML) {
  if (!button) return;
  if (state === 'loading') {
    button.disabled = true;
    button.innerHTML = '<span>Enviando...</span>';
  } else if (state === 'sent') {
    button.disabled = true;
    button.innerHTML = '<span>Enviado</span>';
  } else {
    button.disabled = false;
    button.innerHTML = originalHTML;
    refreshIcons();
  }
}

function collectFormData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function validateRequired(form) {
  const requiredFields = Array.from(form.querySelectorAll('[required]'));
  let firstInvalid = null;

  requiredFields.forEach((field) => {
    const isInvalid = !field.value || !field.checkValidity();
    field.classList.toggle('is-invalid', isInvalid);
    if (isInvalid && !firstInvalid) firstInvalid = field;
  });

  if (firstInvalid) {
    firstInvalid.focus({ preventScroll: true });
    firstInvalid.reportValidity();
    return false;
  }

  return true;
}

function buildLeadMessage(data) {
  return [
    'Ola Mateus,',
    '',
    'Vim pelo site da E4D Consultoria e gostaria de saber mais.',
    '',
    `Nome: ${data.nome || ''}`,
    `E-mail: ${data.email || ''}`,
    `Telefone: ${data.telefone || ''}`,
    `Empresa: ${data.empresa || ''}`,
    data.dor ? `Principal dor: ${data.dor}` : '',
    data.mensagem ? `Mensagem: ${data.mensagem}` : '',
  ].filter(Boolean).join('\n');
}

function closeMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  const toggle = document.getElementById('navToggle');
  if (!menu || !toggle) return;
  menu.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
}

function initLeadModal() {
  const modal = document.getElementById('waModal');
  const modalClose = document.getElementById('waModalClose');
  const modalForm = document.getElementById('waModalForm');
  const modalTitle = document.getElementById('waModalTitle');
  const modalDescription = document.getElementById('waModalDescription');
  const modalIcon = document.getElementById('waModalIcon');
  const modalSubmitContent = document.getElementById('waModalSubmitContent');

  if (!modal || !modalForm) return;

  const modalCopy = {
    email: {
      title: 'Fale com a E4D',
      description: 'Preencha os dados para enviar sua mensagem.',
      submit: 'Enviar mensagem',
      icon: 'mail',
    },
    whatsapp: {
      title: 'Fale pelo WhatsApp',
      description: 'Preencha os dados antes de iniciar a conversa.',
      submit: 'Continuar no WhatsApp',
      icon: 'message-circle',
    },
  };

  const setMode = (channel = 'email') => {
    const copy = modalCopy[channel] || modalCopy.email;
    leadModalChannel = channel;
    modalTitle.textContent = copy.title;
    modalDescription.textContent = copy.description;
    modalSubmitContent.textContent = copy.submit;
    modalIcon.innerHTML = `<i data-lucide="${copy.icon}"></i>`;
    refreshIcons();
  };

  const open = (channel = 'email') => {
    setMode(channel);
    modal.classList.add('open');
    document.body.classList.add('modal-open');
  };

  const close = () => {
    modal.classList.remove('open');
    document.body.classList.remove('modal-open');
  };

  document.querySelectorAll('[data-lead-modal]').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      closeMobileMenu();
      open(trigger.dataset.leadModal || 'email');
    });
  });

  if (modalClose) modalClose.addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modal.classList.contains('open')) close();
  });

  modalForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateRequired(modalForm)) return;

    const data = collectFormData(modalForm);
    if (leadModalChannel === 'whatsapp') {
      window.open(buildWhatsAppUrl(buildLeadMessage(data)), '_blank', 'noopener');
      pushLeadEvent({
        formName: 'modal_lead',
        channel: 'whatsapp',
        data,
        requiredFields: ['nome', 'email', 'telefone', 'empresa'],
      });
      modalForm.reset();
      close();
      return;
    }

    const submitButton = modalForm.querySelector('button[type="submit"]');
    const originalHTML = submitButton.innerHTML;
    setButtonState(submitButton, 'loading', originalHTML);

    try {
      await submitLeadToEmail(data);
      pushLeadEvent({
        formName: 'modal_lead',
        channel: 'email',
        data,
        requiredFields: ['nome', 'email', 'telefone', 'empresa'],
      });
      setButtonState(submitButton, 'sent', originalHTML);
      window.setTimeout(() => {
        modalForm.reset();
        close();
        setButtonState(submitButton, 'idle', originalHTML);
      }, 1200);
    } catch (error) {
      console.error('Falha ao enviar formulario de lead:', error);
      window.open(buildWhatsAppUrl(buildLeadMessage(data)), '_blank', 'noopener');
      pushLeadEvent({
        formName: 'modal_lead',
        channel: 'whatsapp_fallback',
        data,
        requiredFields: ['nome', 'email', 'telefone', 'empresa'],
      });
      setButtonState(submitButton, 'idle', originalHTML);
      close();
    }
  });
}

function initNavigation() {
  const nav = document.getElementById('siteNav');
  const toggle = document.getElementById('navToggle');
  const menu = document.getElementById('mobileMenu');
  const progress = document.querySelector('.scroll-progress');

  if (toggle && menu) {
    toggle.addEventListener('click', () => {
      const isOpen = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMobileMenu);
    });
  }

  const onScroll = () => {
    if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 40);
    if (!progress) return;
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - doc.clientHeight;
    const pct = scrollable > 0 ? (doc.scrollTop / scrollable) * 100 : 0;
    progress.style.width = `${pct}%`;
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

function initContactForm() {
  const form = document.getElementById('contato-form');
  if (!form) return;

  const submitButton = form.querySelector('button[type="submit"]');
  const originalHTML = submitButton.innerHTML;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateRequired(form)) return;

    const data = collectFormData(form);
    setButtonState(submitButton, 'loading', originalHTML);

    try {
      await submitLeadToEmail(data);
      pushLeadEvent({
        formName: 'formulario_contato',
        channel: 'email',
        data,
        requiredFields: ['nome', 'email', 'telefone', 'empresa'],
      });
      form.reset();
      setButtonState(submitButton, 'sent', originalHTML);
      window.setTimeout(() => setButtonState(submitButton, 'idle', originalHTML), 1300);
    } catch (error) {
      console.error('Falha ao enviar formulario de contato:', error);
      window.alert('Nao foi possivel enviar por e-mail agora. Vamos abrir o WhatsApp para continuar a conversa.');
      window.open(buildWhatsAppUrl(buildLeadMessage(data)), '_blank', 'noopener');
      pushLeadEvent({
        formName: 'formulario_contato',
        channel: 'whatsapp_fallback',
        data,
        requiredFields: ['nome', 'email', 'telefone', 'empresa'],
      });
      setButtonState(submitButton, 'idle', originalHTML);
    }
  });
}

function animateCount(el) {
  if (el.querySelector('*')) return;

  const original = el.textContent.trim();
  const match = original.match(/^([^0-9]*)([0-9]+(?:\.[0-9]+)?)(.*)$/);
  if (!match) return;

  const [, prefix, numStr, suffix] = match;
  const target = parseFloat(numStr);
  const duration = 1400;
  const start = performance.now();

  const tick = (now) => {
    const elapsed = Math.min(now - start, duration);
    const ease = 1 - Math.pow(1 - elapsed / duration, 3);
    el.textContent = prefix + Math.round(target * ease) + suffix;
    if (elapsed < duration) requestAnimationFrame(tick);
    else el.textContent = original;
  };

  requestAnimationFrame(tick);
}

function initMetricCounters() {
  const counters = document.querySelectorAll('.metric-tile strong, .proof-metrics strong, .dash-kpis strong');
  if (!counters.length || typeof IntersectionObserver === 'undefined') return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateCount(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.6 }
  );

  counters.forEach((el) => observer.observe(el));
}

function initBarChart() {
  const chart = document.querySelector('.bar-chart');
  if (!chart || typeof IntersectionObserver === 'undefined') return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        chart.classList.add('animated');
        observer.disconnect();
      }
    },
    { threshold: 0.35 }
  );

  observer.observe(chart);
}

function initReveal() {
  const elements = document.querySelectorAll('[data-reveal]');
  if (!elements.length) return;

  if (typeof IntersectionObserver === 'undefined') {
    elements.forEach((el) => el.classList.add('in-view'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.07 }
  );

  elements.forEach((el) => observer.observe(el));
}

initIcons();
initGoogleTagManager();
initNavigation();
initLeadModal();
initContactForm();
initMetricCounters();
initBarChart();
initReveal();
