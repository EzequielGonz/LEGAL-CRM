# Sonido del motor de reels v2: efectos y música de marca sintetizados con numpy (sin licencias ni costo).
# Base tomada del motor viejo (.claude/referencias/redes/herramientas/reels/build.py) y ajustada para el loop.
import wave
import numpy as np
SR = 48000
rng = np.random.default_rng(5)
def bp(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4); return np.fft.irfft(X, len(x))
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def sweep(f0, f1, d): n = int(d * SR); f = np.linspace(f0, f1, n); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def S_ding():
    t = np.arange(int(1.0 * SR)) / SR; x = np.sin(2*np.pi*1318*t)*np.exp(-t/.33) + .55*np.sin(2*np.pi*1975*t)*np.exp(-t/.22)
    t2 = np.clip(t - .11, 0, None); x += (t > .11) * (np.sin(2*np.pi*1760*t2)*np.exp(-t2/.38) + .45*np.sin(2*np.pi*2637*t2)*np.exp(-t2/.28)); return x * .45
def S_popin(): n = int(.12*SR); return sweep(1100, 520, .12) * env(n, .002, .03) * .6
def S_popout(): n = int(.18*SR); return sweep(600, 1300, .18)*env(n, .003, .04)*.5 + bp(rng.standard_normal(n), 1500, 7000)*np.hanning(n)*.1
def S_click(): n = int(.03*SR); return bp(rng.standard_normal(n), 1800, 9000)*env(n, .0005, .005)*.6 + sweep(220, 160, .03)*env(n, .0005, .008)*.25
def S_whoosh(d=.38, lo=300, hi=7000):
    n = int(d*SR); x = rng.standard_normal(n); out = np.zeros(n); k = 8
    for i in range(k):
        a, b = i*n//k, (i+1)*n//k; c = lo*(hi/lo)**(i/k); out[a:b] = bp(x, c*.6, c*1.8)[a:b]
    return out * np.sin(np.pi*np.linspace(0, 1, n))**2 * .32
def S_boom():
    n = int(1.3*SR); t = np.arange(n)/SR; f = 52 + 90*np.exp(-t/.05)
    x = np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.42) + bp(rng.standard_normal(n), 80, 3000)*np.exp(-t/.05)*.45; return np.tanh(x*1.5)*.7
def S_thud():
    n = int(.45*SR); t = np.arange(n)/SR; f = 68 + 110*np.exp(-t/.03); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.15)*.65
def S_tick(): n = int(.14*SR); t = np.arange(n)/SR; return (np.sin(2*np.pi*1046*t) + .5*np.sin(2*np.pi*2093*t))*np.exp(-t/.03)*.45
def S_chime(): t = np.arange(int(.6*SR))/SR; return (np.sin(2*np.pi*1568*t) + .4*np.sin(2*np.pi*3136*t))*np.exp(-t/.17)*.3
def S_riser(d=2.0):
    n = int(d*SR); t = np.arange(n)/SR; return S_whoosh(d, 200, 9000)*2.0*(t/d)**2 + sweep(180, 720, d)*(t/d)**2*.1
def S_paper():
    n = int(.5*SR); return bp(rng.standard_normal(n), 1200, 8000)*np.hanning(n)**.5*np.abs(np.sin(np.linspace(0, 18, n)))*.18
def S_printer():
    n = int(1.2*SR); t = np.arange(n)/SR; g = (np.sin(2*np.pi*14*t) > 0).astype(float)
    return bp(rng.standard_normal(n), 900, 5000)*g*np.minimum(1, (1.2-t)/.2)*.16 + np.sin(2*np.pi*90*t)*.05*g
def S_scratch():
    n = int(.42*SR); return bp(rng.standard_normal(n), 2500, 9000)*np.abs(np.sin(np.linspace(0, 9, n)))*np.hanning(n)*.35
SFX = {'ding': S_ding, 'popin': S_popin, 'popout': S_popout, 'click': S_click, 'whoosh': S_whoosh, 'boom': S_boom, 'thud': S_thud,
       'tick': S_tick, 'chime': S_chime, 'riser': S_riser, 'paper': S_paper, 'printer': S_printer, 'scratch': S_scratch}

def add(buf, t, x, g=1.0):
    i = int(max(0, t)*SR); j = min(len(buf), i + len(x))
    if i < len(buf): buf[i:j] += x[:j-i]*g

n2f = lambda m: 440*2**((m-69)/12)
def kick(): n = int(.42*SR); t = np.arange(n)/SR; f = 48+110*np.exp(-t/.035); return np.tanh(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.2)*2)*.75
def clap():
    n = int(.3*SR); t = np.arange(n)/SR; e = np.exp(-t/.07)
    for o in (0, .011, .022): e = e + (t > o)*np.exp(-np.clip(t-o, 0, None)/.008)*.6
    return bp(rng.standard_normal(n), 900, 5000)*e*.25
def hat(d=.05): n = int(d*SR); t = np.arange(n)/SR; return bp(rng.standard_normal(n), 7000, 16000)*np.exp(-t/(d/4))*.2
def keys(fs, d, bright=1.0):
    n = int(d*SR); t = np.arange(n)/SR
    x = sum(np.sin(2*np.pi*f*t) + .35*bright*np.sin(2*np.pi*f*2*t)*np.exp(-t/.4) + .12*bright*np.sin(2*np.pi*f*3*t)*np.exp(-t/.2) for f in fs)/len(fs)
    return x*np.exp(-t/(d*.7))*np.minimum(1, t/.008)*.22
def pad(fs, d):
    n = int(d*SR); t = np.arange(n)/SR; x = sum(np.sin(2*np.pi*f*t + .6*np.sin(2*np.pi*.25*t)) + .25*np.sin(2*np.pi*f*2.004*t) for f in fs)/len(fs)
    return x*np.minimum(1, t/.4)*np.minimum(1, np.maximum(0, d-t)/.4)*.12
def bass(f, d): n = int(d*SR); t = np.arange(n)/SR; return (np.sin(2*np.pi*f*t) + .3*np.tanh(3*np.sin(2*np.pi*f*t)))*np.minimum(1, t/.01)*np.exp(-t/(d*1.3))*.38
def marimba(f, d=.35): n = int(d*SR); t = np.arange(n)/SR; return (np.sin(2*np.pi*f*t) + .3*np.sin(2*np.pi*f*4*t)*np.exp(-t/.03))*np.exp(-t/.11)*.2
def pluck(f, d=.3): n = int(d*SR); t = np.arange(n)/SR; x = np.sign(np.sin(2*np.pi*f*t))*.25 + np.sin(2*np.pi*f*t); return bp(x, 150, 2600)*np.exp(-t/.09)*.12

ESTILO = {
  'vita': dict(bpm=78, prog=[(50, [62, 65, 69]), (46, [62, 65, 70]), (53, [60, 65, 69]), (48, [60, 64, 67])], kick='suave', hats=1, inst='keys', padv=1),
  'cob': dict(bpm=98, prog=[(48, [64, 67, 72]), (43, [62, 67, 71]), (45, [64, 69, 72]), (41, [65, 69, 72])], kick='suave', hats=2, inst='marimba', padv=.7),
  'autos': dict(bpm=122, prog=[(45, [57, 60, 64]), (41, [57, 60, 65]), (48, [55, 60, 64]), (43, [55, 59, 62])], kick='4x4', hats=4, inst='pluck', padv=.6, bajo8=True),
  'mkt': dict(bpm=104, prog=[(40, [64, 67, 71]), (36, [64, 67, 72]), (43, [62, 67, 71]), (38, [62, 66, 69])], kick='trap', hats=4, inst='pluck', padv=.7),
}
def musica(marca, T, quiebres):
    E = ESTILO[marca]; beat = 60/E['bpm']; bar = 4*beat; N = int((T+1)*SR); M = np.zeros(N); B = np.zeros(N)
    t = 0.0
    while t < T:
        root, ch = E['prog'][int(t/bar) % 4]
        silencio = any(a <= t < b for a, b in quiebres)
        if E['padv']: add(M, t, pad([n2f(m) for m in ch], min(bar, T-t+.5)), E['padv'])
        for k in range(4):
            tb = t + k*beat
            if tb >= T: break
            q = any(a <= tb < b for a, b in quiebres)
            if q: continue
            if E['kick'] == '4x4' or (E['kick'] == 'suave' and k in (0, 2)) or (E['kick'] == 'trap' and k in (0, 2)): add(B, tb, kick(), .9 if E['kick'] != 'suave' else .6)
            if E['kick'] == 'trap' and k == 3: add(B, tb + beat*.5, kick(), .6)
            if E['kick'] in ('4x4', 'trap') and k in (1, 3): add(M, tb, clap())
            for h in range(E['hats']): add(M, tb + h*beat/E['hats'], hat(), .55 if h % 2 else .8)
            if E.get('bajo8'):
                add(M, tb, bass(n2f(root), beat*.45)); add(M, tb + beat/2, bass(n2f(root), beat*.45), .8)
            elif k in (0, 2): add(M, tb, bass(n2f(root), beat*1.8))
            if E['inst'] == 'keys' and k in (0, 2): add(M, tb, keys([n2f(m) for m in ch], beat*2))
            if E['inst'] == 'marimba':
                for j, m in enumerate([ch[0], ch[2], ch[1]+12, ch[2]]): add(M, tb + j*beat/4 if False else tb + (j*beat/2 if j < 2 else 0), marimba(n2f(m+12)), .9) if j < 2 else None
            if E['inst'] == 'pluck':
                for j, m in enumerate([ch[0], ch[2], ch[1]+12, ch[2]]): add(M, tb + j*beat/4, pluck(n2f(m+12)), .8)
        t += bar
    mus = (M + B)[:int(T*SR)]
    fo = int(max(0, T-1.2)*SR); mus[fo:] *= np.linspace(1, 0, len(mus)-fo)
    return mus


def guardar(x, fn):
    """x: mono o (n, 2) en float; escribe WAV 16 bits estéreo a 48 kHz."""
    x = np.clip(x, -1, 1)
    st = x if x.ndim == 2 else np.stack([x, x], 1)
    w = wave.open(fn, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype('<i2').tobytes()); w.close()

def S_typing(d=1.2):
    x = np.zeros(int(d * SR)); r = np.random.default_rng(3); t = 0.0
    while t < d - .05: add(x, t, S_click(), .5 + r.random() * .4); t += .07 + r.random() * .08
    return x
def S_stamp(): x = S_thud() * 1.0; add(x, 0, S_boom(), .55); add(x, .005, S_paper(), .6); return x
def S_glitch():
    n = int(.22 * SR); r = np.random.default_rng(9); x = np.sign(r.standard_normal(n)) * (r.random(n) > .7) * .2
    return bp(x, 800, 9000) * np.hanning(n)
def S_vibra(d=.5): n = int(d * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * 160 * t) * (np.sin(2 * np.pi * 6 * t) > 0) * .2
def S_hit(): x = S_boom() * .8; add(x, 0, S_thud(), .8); return x
SFX.update({'typing': S_typing, 'stamp': S_stamp, 'glitch': S_glitch, 'vibra': S_vibra, 'hit': S_hit})

def musica_loop(marca, T):
    """Música de marca de largo T, sin fundido largo al final para que el reel cierre en loop."""
    m = musica(marca, T + 1.3, [])[:int(T * SR)]
    k = int(.06 * SR); m[:k] *= np.linspace(0, 1, k); k2 = int(.25 * SR); m[-k2:] *= np.linspace(1, .35, k2)
    return m
