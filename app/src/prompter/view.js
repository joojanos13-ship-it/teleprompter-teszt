// A prompter képe: szöveg, olvasási vonal, kiemelés, folyamatos görgetés.

export class PrompterNezet {
  /**
   * @param {HTMLElement} doboz
   * @param {import('../script/words.js').Szoveg} szoveg
   * @param {{kezi?:boolean, vonal?:number, onKoppintas?:(i:number)=>void}} [b]
   *   kezi: a felhasználó görgeti; vonal: az olvasási vonal helye a doboz magasságához képest
   */
  constructor(doboz, szoveg, b = {}) {
    this.doboz = doboz;
    this.szoveg = szoveg;
    this.kezi = !!b.kezi;
    this.vonal = b.vonal ?? 0.3;
    this.y = 0;
    this.kiemelt = -1;

    doboz.classList.add('prompter');
    doboz.classList.toggle('kezi', this.kezi);
    this.lap = document.createElement('div');
    this.lap.className = 'prompter-lap';
    /** @type {HTMLElement[]} */ this.spanok = [];
    let bek = document.createElement('p');
    for (const e of szoveg.elemek) {
      if (e.tipus === 'szo') {
        const s = document.createElement('span');
        s.textContent = szoveg.szavak[e.i].nyers;
        s.dataset.i = String(e.i);
        this.spanok.push(s);
        bek.append(s, ' ');
      } else if (e.tipus === 'jelzes') {
        const j = document.createElement('b');
        j.className = 'jelzes';
        j.textContent = e.szoveg;
        bek.append(j, ' ');
      } else if (bek.childNodes.length) {
        this.lap.append(bek);
        bek = document.createElement('p');
      }
    }
    if (bek.childNodes.length) this.lap.append(bek);
    doboz.replaceChildren(this.lap);
    if (!this.kezi) {
      this.jel = document.createElement('div');
      this.jel.className = 'olvasasi-vonal';
      this.vonalHely(this.vonal);
      doboz.append(this.jel);
    }
    if (b.onKoppintas) {
      const fn = b.onKoppintas;
      doboz.addEventListener('pointerdown', (e) => {
        const s = /** @type {HTMLElement} */ (e.target).closest('[data-i]');
        if (s instanceof HTMLElement) {
          s.classList.add('koppintott');
          setTimeout(() => s.classList.remove('koppintott'), 600);
          fn(Number(s.dataset.i));
        }
      });
    }
    this.figyelo = new ResizeObserver(() => this.meretez());
    this.figyelo.observe(doboz);
    this.meretez();
  }

  /** @param {number} hely 0-1 */
  vonalHely(hely) {
    this.vonal = hely;
    if (this.jel) this.jel.style.top = hely * 100 + '%';
  }

  /** Sorok és szóhelyek kiszámítása a tényleges tördelés alapján. */
  meretez() {
    /** @type {number[]} */ this.sor = [];
    /** @type {number[]} */ this.szoY = [];
    /** @type {{top:number, szavak:number[]}[]} */ const sorok = [];
    this.spanok.forEach((s, i) => {
      const top = s.offsetTop;
      const u = sorok[sorok.length - 1];
      if (!u || Math.abs(u.top - top) > 4) sorok.push({ top, szavak: [i] });
      else u.szavak.push(i);
      this.sor.push(sorok.length - 1);
    });
    const mag = this.spanok[0]?.offsetHeight || 0;
    sorok.forEach((s, k) => {
      const kov = k + 1 < sorok.length ? sorok[k + 1].top : s.top + mag;
      // A soron belül a vonal fokozatosan halad lefelé, így a görgetés nem ugrál.
      s.szavak.forEach((i, n) => (this.szoY[i] = s.top + (n / s.szavak.length) * Math.min(kov - s.top, mag * 1.6)));
    });
    this.sorokSzama = sorok.length;
    this.szoY.push((sorok[sorok.length - 1]?.top || 0) + mag);
    this.eloszor = true;
  }

  /** Hány sornyira van egymástól két szó? @param {number} a @param {number} b */
  sorElteres(a, b) {
    return Math.abs(this.sor[a] - this.sor[b]);
  }

  /**
   * @param {number} hely szósorszám törtrésszel
   * @param {number} kiemelt a kiemelendő szó sorszáma
   * @param {number} dt eltelt idő (mp), a simításhoz
   */
  mutat(hely, kiemelt, dt) {
    if (kiemelt !== this.kiemelt) {
      this.spanok[this.kiemelt]?.classList.remove('most');
      this.spanok[kiemelt]?.classList.add('most');
      const a = Math.min(this.kiemelt, kiemelt);
      const b = Math.max(this.kiemelt, kiemelt);
      for (let i = Math.max(0, a); i <= b && i < this.spanok.length; i++) {
        this.spanok[i].classList.toggle('elmult', i < kiemelt);
      }
      this.kiemelt = kiemelt;
    }
    if (this.kezi) return;
    const i = Math.max(0, Math.min(this.spanok.length - 1, Math.floor(hely)));
    const f = Math.min(1, hely - i);
    const cel = this.szoY[i] + f * (this.szoY[i + 1] - this.szoY[i]);
    this.y = this.eloszor ? cel : this.y + (cel - this.y) * (1 - Math.exp(-dt / 0.3));
    this.eloszor = false;
    this.lap.style.transform = `translateY(${this.doboz.clientHeight * this.vonal - this.y - (this.spanok[0]?.offsetHeight || 0) / 2}px)`;
  }

  bezar() {
    this.figyelo.disconnect();
  }
}
