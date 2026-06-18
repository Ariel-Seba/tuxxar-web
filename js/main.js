/* ============================================
   TUXXAR — Main JavaScript
   ============================================ */

/* ---- Load hCaptcha dynamically (avoids SRI warning for changing third-party script) ---- */
(function loadHcaptcha() {
  const s = document.createElement('script');
  s.src = 'https://js.hcaptcha.com/1/api.js';
  s.async = true;
  s.defer = true;
  document.head.appendChild(s);
})();

/* ---- Navbar scroll ---- */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

/* ---- Hamburger menu ---- */
const hamburger = document.getElementById('hamburger');
const navLinks  = document.getElementById('navLinks');

hamburger.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  hamburger.setAttribute('aria-expanded', open);
  document.body.style.overflow = open ? 'hidden' : '';
});

navLinks.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', () => {
    navLinks.classList.remove('open');
    hamburger.setAttribute('aria-expanded', false);
    document.body.style.overflow = '';
  });
});

/* ---- AOS (Animate On Scroll) ---- */
const aosElements = document.querySelectorAll('[data-aos]');
const aosObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('aos-visible'); });
}, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

aosElements.forEach(el => aosObserver.observe(el));

/* ---- Particle Canvas ---- */
(function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, particles, animId;

  function resize() {
    W = canvas.width  = canvas.offsetWidth;
    H = canvas.height = canvas.offsetHeight;
  }

  function createParticles(count = 80) {
    return Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.5 + 0.5,
      opacity: Math.random() * 0.5 + 0.1,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0) p.x = W;
      if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H;
      if (p.y > H) p.y = 0;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0, 212, 255, ${p.opacity})`;
      ctx.fill();
    });

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(0, 212, 255, ${0.07 * (1 - dist / 120)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }
    animId = requestAnimationFrame(draw);
  }

  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(animId);
    resize();
    particles = createParticles();
    draw();
  });

  ro.observe(canvas.parentElement);
  resize();
  particles = createParticles();
  draw();
})();

/* ---- Footer year ---- */
const yearEl = document.getElementById('currentYear');
if (yearEl) yearEl.textContent = new Date().getFullYear();

/* ---- Contact Form ---- */
(function initContactForm() {
  const form       = document.getElementById('contactForm');
  const submitBtn  = document.getElementById('submitBtn');
  const successMsg = document.getElementById('formSuccess');
  const errorMsg   = document.getElementById('formError');
  if (!form) return;

  const rules = {
    nombre:   v => v.trim().length >= 2   ? '' : 'Ingresá tu nombre completo.',
    email:    v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : 'Ingresá un email válido.',
    servicio: v => v !== ''               ? '' : 'Seleccioná un servicio.',
    mensaje:  v => v.trim().length >= 10  ? '' : 'El mensaje debe tener al menos 10 caracteres.',
  };

  function validateField(name, value) {
    if (!rules[name]) return '';
    return rules[name](value);
  }

  function showError(field, msg) {
    const el = form.querySelector(`#${field}`);
    const err = document.getElementById(`error-${field}`);
    if (el)  el.classList.toggle('error', !!msg);
    if (err) err.textContent = msg;
  }

  Object.keys(rules).forEach(name => {
    const el = form.querySelector(`[name="${name}"]`);
    if (!el) return;
    el.addEventListener('blur', () => showError(name, validateField(name, el.value)));
    el.addEventListener('input', () => { if (el.classList.contains('error')) showError(name, validateField(name, el.value)); });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    let valid = true;
    Object.keys(rules).forEach(name => {
      const el = form.querySelector(`[name="${name}"]`);
      const msg = el ? validateField(name, el.value) : 'Campo requerido.';
      if (msg) { showError(name, msg); valid = false; }
    });

    /* Validate hCaptcha */
    const captchaResponse = window.hcaptcha ? hcaptcha.getResponse() : '';
    if (!captchaResponse) {
      document.getElementById('error-captcha').textContent = 'Por favor completá el captcha.';
      valid = false;
    } else {
      document.getElementById('error-captcha').textContent = '';
    }

    if (!valid) return;

    submitBtn.disabled = true;
    submitBtn.querySelector('.btn-text').style.display = 'none';
    submitBtn.querySelector('.btn-loader').style.display = 'inline-flex';
    successMsg.style.display = 'none';
    errorMsg.style.display   = 'none';

    try {
      const data = new FormData(form);
      data.append('h-captcha-response', captchaResponse);

      const res = await fetch('contact.php', { method: 'POST', body: data });
      const json = await res.json();

      if (json.success) {
        form.reset();
        if (window.hcaptcha) hcaptcha.reset();
        successMsg.style.display = 'flex';
        form.querySelector('[name="nombre"]').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        errorMsg.style.display = 'block';
      }
    } catch {
      errorMsg.style.display = 'block';
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector('.btn-text').style.display = 'inline';
      submitBtn.querySelector('.btn-loader').style.display = 'none';
    }
  });
})();
