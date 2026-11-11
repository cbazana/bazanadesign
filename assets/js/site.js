(() => {
  // Hero: shader de vidro canelado (ruído de base + brilho que segue o mouse + refração diagonal + grão)
  const cv = document.querySelector('.hero-shader');
  const iniciarShader = () => {
    if (!cv || getComputedStyle(cv.parentElement).display === 'none') return;
    const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) return;
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const vs = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
    const fs = `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uM; uniform float uV;
const vec3 cA = vec3(0.055,0.075,0.067);   // quase preto esverdeado
const vec3 cB = vec3(0.094,0.302,0.235);   // primary/800
const vec3 cG = vec3(0.420,0.745,0.612);   // primary/400
const vec3 cH = vec3(0.937,0.980,0.957);   // primary/50
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
vec3 cena(vec2 p){
  float k = fbm(p*1.7 + vec2(uT*.025, -uT*.018));
  vec3 c = mix(cA, cB, smoothstep(.25,.85,k));
  float d = length(p - uM);
  c += cG * exp(-d*d*9.) * min(.07 + uV*.3, .16);
  return c;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x*asp, uv.y);
  float ang = radians(-31.);
  vec2 dir = vec2(cos(ang), sin(ang));
  float q = dot(p, dir) * 6. + uT * .15;
  float f = fract(q);
  float s = f*2. - 1.;                       // -1..1 dentro de cada canelura
  float lente = s * sqrt(max(0., 1. - s*s*.85)); // perfil arredondado
  vec2 off = dir * lente * .09;               // refração
  float ab = .61 * .012;                      // aberração cromática
  vec3 col;
  col.r = cena(p + off + dir*ab).r;
  col.g = cena(p + off).g;
  col.b = cena(p + off - dir*ab).b;
  col *= .78 + .22*(1. - s*s);                // volume de cada canelura
  float brilho = smoothstep(.55, 1., abs(s)) * .07 * (s > 0. ? 1. : .3);
  col += cH * brilho;
  col += (h(gl_FragCoord.xy + fract(uT)*91.) - .5) * .05; // grão
  gl_FragColor = vec4(col, 1.);
}`;
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return;
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (k) => gl.getUniformLocation(pr, k);
    const uRes = U('uRes'), uT = U('uT'), uM = U('uM'), uV = U('uV');

    let w = 0, hgt = 0;
    const ajustar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = cv.clientWidth; hgt = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(uRes, cv.width, cv.height);
    };
    ajustar();
    window.addEventListener('resize', ajustar);

    // mouse suavizado, em coordenadas do shader (x com proporção, y de baixo para cima)
    const alvo = { x: .65 * (w / hgt), y: .6 }, m = { ...alvo };
    let vel = 0, ultimo = null;
    window.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect();
      if (e.clientY > r.bottom) return;
      const x = ((e.clientX - r.left) / r.width) * (w / hgt);
      const y = 1 - (e.clientY - r.top) / r.height;
      if (ultimo) vel = Math.min(1, vel + Math.hypot(x - ultimo.x, y - ultimo.y) * 3);
      ultimo = { x, y }; alvo.x = x; alvo.y = y;
    }, { passive: true });

    let visivel = true, t0 = performance.now();
    new IntersectionObserver(([en]) => { visivel = en.isIntersecting; if (visivel && !reduz) requestAnimationFrame(quadro); }).observe(cv);
    const desenhar = (t) => {
      m.x += (alvo.x - m.x) * .06; m.y += (alvo.y - m.y) * .06; vel *= .95;
      gl.uniform1f(uT, t); gl.uniform2f(uM, m.x, m.y); gl.uniform1f(uV, vel);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const quadro = (agora) => { if (!visivel) return; desenhar((agora - t0) / 1000); requestAnimationFrame(quadro); };
    if (reduz) desenhar(8); else requestAnimationFrame(quadro);
    cv.classList.add('on');
  };
  iniciarShader();

  // Bento do "Quem faz": luz que segue o cursor, inclinação 3D da foto e contagem dos números
  const bento = document.querySelector('.bento');
  if (bento) {
    const semMov = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    bento.querySelectorAll('.bt').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
        if (!semMov && card.hasAttribute('data-tilt')) {
          const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
          card.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
        }
      });
      if (card.hasAttribute('data-tilt')) card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
    const contar = () => {
      bento.querySelectorAll('[data-conta]').forEach((el) => {
        const fim = +el.dataset.conta;
        if (semMov) { el.textContent = fim; return; }
        const t0 = performance.now(), dur = 1600;
        const passo = (t) => {
          const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
          el.textContent = Math.round(fim * e);
          if (k < 1) requestAnimationFrame(passo);
        };
        el.textContent = '0'; requestAnimationFrame(passo);
      });
    };
    if ('IntersectionObserver' in window) {
      const ioB = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        bento.classList.add('vis'); contar(); ioB.disconnect();
        setTimeout(() => bento.classList.add('desenhado'), 2600); // fim do traço dos ícones
      }, { threshold: 0.25 });
      ioB.observe(bento);
    } else bento.classList.add('vis', 'desenhado');
  }

  // "O problema": painéis em tela cheia que sobem um sobre o outro conforme o scroll
  const pp = document.querySelector('.sec-pp');
  if (pp && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const paineis = [...pp.querySelectorAll('.pp')];
    const pontos = [...pp.querySelectorAll('.pp-ponto')];
    const caixaPontos = pp.querySelector('.pp-pontos');
    const n = paineis.length;
    let pedido = false;
    const suave = (x) => x * x * (3 - 2 * x);
    const atualizar = () => {
      pedido = false;
      const r = pp.getBoundingClientRect();
      const total = pp.offsetHeight - window.innerHeight;
      const prog = Math.max(0, Math.min(1, -r.top / total)) * (n - 1);   // 0 .. n-1
      paineis.forEach((el, i) => {
        if (i > 0) {
          const k = suave(Math.max(0, Math.min(1, prog - (i - 1))));
          el.style.setProperty('--y', `${(1 - k) * 100}%`);
        }
        const cobre = suave(Math.max(0, Math.min(1, prog - i)));   // quanto o próximo já cobriu este
        el.style.setProperty('--s', (1 - cobre * .06).toFixed(3));
        el.style.setProperty('--o', (1 - cobre * .5).toFixed(3));
      });
      const ativo = Math.min(n - 1, Math.round(prog));
      pontos.forEach((p, i) => p.classList.toggle('on', i === ativo));
      caixaPontos.classList.toggle('claro', ativo >= 3);
    };
    const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(atualizar); } };
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    atualizar();
  }

  // Formulário "Site do zero": validação simples e envio para o CRM
  const fc = document.getElementById('form-contato');
  if (fc) {
    const msg = fc.querySelector('.cf-msg');
    const btnEnvio = fc.querySelector('.cf-btn');
    const marcar = (el, ruim) => (el.closest('.cf-campo') || el.closest('.cf-aceite')).classList.toggle('erro', ruim);
    fc.querySelectorAll('input, select, textarea').forEach((el) => el.addEventListener('input', () => marcar(el, false)));
    fc.addEventListener('submit', async (e) => {
      e.preventDefault();
      const campos = [...fc.querySelectorAll('[required]')];
      let primeiro = null;
      campos.forEach((el) => { const ruim = !el.checkValidity(); marcar(el, ruim); if (ruim && !primeiro) primeiro = el; });
      if (primeiro) { msg.className = 'cf-msg falha'; msg.textContent = 'Confira os campos destacados.'; primeiro.focus(); return; }
      const d = Object.fromEntries(new FormData(fc));
      const corpo = {
        nome: d.nome, email: d.email, empresa_site: d.empresa_site || '',
        respostas: { servico: d.servico, descricao: d.descricao, tamanho: d.tamanho, orcamento: d.orcamento }
      };
      btnEnvio.disabled = true; btnEnvio.textContent = 'Enviando...'; msg.className = 'cf-msg'; msg.textContent = '';
      try {
        const r = await fetch(fc.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
        if (!r.ok) throw new Error(r.status);
        fc.classList.add('enviado');
        msg.className = 'cf-msg ok';
        msg.textContent = `Obrigado, ${String(d.nome).split(' ')[0]}. Recebi o seu pedido e respondo por e-mail com os próximos passos.`;
      } catch {
        msg.className = 'cf-msg falha';
        msg.innerHTML = 'Não consegui enviar agora. Tente de novo ou escreva para <a href="mailto:cassio.bazana@bazanadesign.com.br">cassio.bazana@bazanadesign.com.br</a>.';
      } finally {
        btnEnvio.disabled = false; btnEnvio.textContent = 'Entre em contato';
      }
    });
  }

  const topo = document.getElementById('topo');
  const onScroll = () => topo.classList.toggle('rolou', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Menu mobile
  const btn = document.querySelector('.menu-btn');
  const menu = document.getElementById('menu');
  btn.addEventListener('click', () => {
    const aberto = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!aberto));
    btn.setAttribute('aria-label', aberto ? 'Abrir menu' : 'Fechar menu');
    menu.classList.toggle('aberto', !aberto);
  });
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
    btn.setAttribute('aria-expanded', 'false');
    menu.classList.remove('aberto');
  }));

  // Serviços: faixa contínua. Duplica os cards (cópias escondidas de leitores de tela e do Tab)
  // e calcula distância e duração para uma velocidade lenta e constante.
  const trilho = document.getElementById('servs');
  if (trilho && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const originais = [...trilho.children];
    originais.forEach((c) => {
      const copia = c.cloneNode(true);
      copia.setAttribute('aria-hidden', 'true');
      copia.setAttribute('tabindex', '-1');
      copia.classList.add('copia');
      trilho.appendChild(copia);
    });
    const VELOCIDADE = 28; // pixels por segundo
    const mede = () => {
      const dist = trilho.children[originais.length].offsetLeft - originais[0].offsetLeft;
      trilho.style.setProperty('--dist', dist + 'px');
      trilho.style.setProperty('--dur', (dist / VELOCIDADE).toFixed(1) + 's');
    };
    trilho.classList.add('auto');
    mede();
    window.addEventListener('resize', mede);
    document.fonts && document.fonts.ready.then(mede);
  }

  // Dropdown de serviços
  const drop = document.querySelector('.drop');
  const dropBtn = drop.querySelector('.drop-btn');
  const setDrop = (v) => { drop.classList.toggle('aberto', v); dropBtn.setAttribute('aria-expanded', String(v)); };
  dropBtn.addEventListener('click', (e) => { e.stopPropagation(); setDrop(!drop.classList.contains('aberto')); });
  const hover = window.matchMedia('(hover: hover) and (min-width: 861px)');
  drop.addEventListener('mouseenter', () => hover.matches && setDrop(true));
  drop.addEventListener('mouseleave', () => hover.matches && setDrop(false));
  document.addEventListener('click', (e) => { if (!drop.contains(e.target)) setDrop(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrop(false); });

  // Revelar ao rolar
  const alvos = document.querySelectorAll('.sec-head, .dor, .carr, .jornada li, .etapas li, .ad-item, .contato-txt, .contato-form, .faq-lista');
  const jornada = document.querySelector('.jornada');
  if (!('IntersectionObserver' in window)) { if (jornada) jornada.style.setProperty('--prog', 1); return; }
  alvos.forEach((el) => el.classList.add('rev'));
  const io = new IntersectionObserver((entradas) => {
    entradas.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('vis');
      io.unobserve(en.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  alvos.forEach((el) => io.observe(el));

  if (jornada) {
    const ioJ = new IntersectionObserver(([en]) => {
      if (en.isIntersecting) { jornada.style.setProperty('--prog', 1); ioJ.disconnect(); }
    }, { threshold: 0.4 });
    ioJ.observe(jornada);
  }
})();
