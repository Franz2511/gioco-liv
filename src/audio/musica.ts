import Phaser from 'phaser';
import type { VoceAudio } from '../risorse/manifest';

/* =====================================================================================
   Musica: un brano alla volta, con dissolvenza incrociata nei cambi.
   Vive per tutta la partita (nel registry), indipendente dalle scene.
   Finché non arrivano i brani veri, ogni voce del manifest suona un accordo segnaposto.
   ===================================================================================== */

/**
 * Accordo segnaposto: note sinusoidali morbide, con un lento respiro di volume.
 * Le frequenze si arrotondano perché il giro chiuda senza scatti (loop perfetto).
 */
export function creaAccordo(sound: Phaser.Sound.BaseSoundManager, accordo: number[], durata: number): AudioBuffer | null {
  const ctx = (sound as Phaser.Sound.WebAudioSoundManager).context;
  if (!ctx) return null; // audio non disponibile: si gioca in silenzio
  const sr = ctx.sampleRate, n = Math.floor(sr * durata), buf = ctx.createBuffer(2, n, sr);
  const giri = accordo.map((f) => Math.max(1, Math.round(f * durata)));
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = i / n; // 0..1 lungo il giro
      let v = 0;
      giri.forEach((g, k) => {
        const respiro = 0.55 + 0.45 * Math.sin(2 * Math.PI * (t * (k % 2 ? 1 : 2) + k * 0.37));
        v += Math.sin(2 * Math.PI * (g + ch) * t) * respiro; // canale destro leggermente sfasato: un po' di ampiezza
      });
      out[i] = (v / giri.length) * 0.5;
    }
  }
  return buf;
}

interface Traccia { chiave: string; suono: Phaser.Sound.BaseSound; da: number; a: number; t: number; durata: number; poi?: () => void }

export class Musica {
  private corrente: Traccia | null = null;
  private uscenti: Traccia[] = [];

  constructor(private readonly game: Phaser.Game, private readonly voci: Record<string, VoceAudio>) {
    game.events.on(Phaser.Core.Events.STEP, (_t: number, dt: number) => this.passo(dt));
  }

  get brano(): string | null { return this.corrente?.chiave ?? null; }

  /** Cambia brano con una dissolvenza di `ms`. null: silenzio. Lo stesso brano non riparte. */
  suona(chiave: string | null, ms = 1500) {
    if (chiave === this.brano) return;
    if (this.corrente) {
      const c = this.corrente;
      this.uscenti.push({ ...c, da: this.volume(c.suono), a: 0, t: 0, durata: ms, poi: () => c.suono.destroy() });
      this.corrente = null;
    }
    if (chiave == null) return;
    const v = this.voci[chiave];
    if (!v || !this.game.cache.audio.exists(chiave)) { console.warn(`Musica: brano "${chiave}" non disponibile`); return; }
    const suono = this.game.sound.add(chiave, { loop: true, volume: 0 });
    suono.play();
    this.corrente = { chiave, suono, da: 0, a: v.volume, t: 0, durata: ms };
  }

  private volume(s: Phaser.Sound.BaseSound) { return (s as Phaser.Sound.WebAudioSound).volume ?? 0; }

  private passo(dt: number) {
    const avanza = (x: Traccia) => {
      x.t = Math.min(x.durata, x.t + dt);
      const k = x.durata ? x.t / x.durata : 1;
      (x.suono as Phaser.Sound.WebAudioSound).setVolume?.(x.da + (x.a - x.da) * k);
      return k >= 1;
    };
    if (this.corrente && this.corrente.t < this.corrente.durata) avanza(this.corrente);
    this.uscenti = this.uscenti.filter((x) => { if (avanza(x)) { x.poi?.(); return false; } return true; });
  }
}
