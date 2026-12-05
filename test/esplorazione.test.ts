import { readFileSync } from 'node:fs';
import { chiaveTileset, contiene, flagInnesco, leggiMappa, partenza, problemiMappa, puntoConNome, risolvi, type MappaTiled } from '../src/core/esplorazione/mappa';
import { direzioneDa, direzioneVerso, puntoDavanti, velocita } from '../src/core/esplorazione/movimento';
import { elencoArchivio, problemiLibri, raccogli } from '../src/core/libri';
import { cosaDice, problemiPersonaggi } from '../src/core/personaggi';
import { problemiDialoghi } from '../src/core/dialogo';
import { problemiScene } from '../src/core/regia';
import { riposaScheda } from '../src/core/riposo';
import { schedaNuova } from '../src/core/crescita';
import { problemiManifest } from '../src/risorse/manifest';

const leggi = (f: string) => JSON.parse(readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'));

/** Mappa minima di Tiled, per i test. */
function mappa(oggetti: object[], extra: Partial<MappaTiled> = {}): MappaTiled {
  return {
    width: 4, height: 3, tilewidth: 32, tileheight: 32, orientation: 'orthogonal', infinite: false,
    layers: [
      { type: 'tilelayer', name: 'terreno', data: new Array(12).fill(1) },
      { type: 'objectgroup', name: 'oggetti', objects: oggetti as never },
    ],
    tilesets: [{ firstgid: 1, name: 't', image: '../grafica/t.png' }],
    ...extra,
  };
}
const RIF = { tile: 32, personaggi: ['png'], libri: ['l1'], scene: ['s1'], brani: ['b1'], partenze: { qui: ['inizio'], la: ['porta'] } };
const prop = (o: Record<string, string | boolean>) => Object.entries(o).map(([name, value]) => ({ name, value }));

describe('mappe di Tiled', () => {
  it('legge oggetti, classi (type o class), proprietà e punti', () => {
    const m = leggiMappa(mappa([
      { id: 1, name: 'inizio', type: 'partenza', x: 40, y: 50, point: true },
      { id: 2, name: 'u', class: 'uscita', x: 0, y: 0, width: 32, height: 16, properties: prop({ mappa: 'la', partenza: 'porta' }) },
    ]));
    expect(m.larghezza).toBe(128);
    expect(m.altezza).toBe(96);
    expect(partenza(m, 'inizio')).toMatchObject({ cx: 40, cy: 50, larghezza: 0 });
    expect(puntoConNome(m, 'inizio')).toBeDefined();
    const u = m.oggetti[1];
    expect(u).toMatchObject({ tipo: 'uscita', cx: 16, cy: 8, proprieta: { mappa: 'la', partenza: 'porta' } });
    expect(contiene(u, 31, 15)).toBe(true);
    expect(contiene(u, 33, 8)).toBe(false);
    expect(contiene(u, 33, 8, 2)).toBe(true);
  });

  it('una mappa corretta non ha problemi', () => {
    expect(problemiMappa(mappa([
      { id: 1, name: 'inizio', type: 'partenza', x: 40, y: 50, point: true },
      { id: 2, name: 'u', type: 'uscita', x: 0, y: 0, width: 32, height: 16, properties: prop({ mappa: 'la', partenza: 'porta' }) },
      { id: 3, name: 'p', type: 'personaggio', x: 5, y: 5, point: true, properties: prop({ id: 'png' }) },
      { id: 4, name: 'i', type: 'innesco', x: 5, y: 5, width: 10, height: 10, properties: prop({ scena: 's1', una_volta: true }) },
      { id: 5, name: 'b', type: 'libro', x: 5, y: 5, point: true, properties: prop({ id: 'l1' }) },
    ], { properties: prop({ musica: 'b1' }) }), RIF)).toEqual([]);
  });

  it('segnala riferimenti sbagliati, partenze mancanti e formato non adatto', () => {
    const p = problemiMappa(mappa([
      { id: 1, name: 'u', type: 'uscita', x: 0, y: 0, width: 32, height: 16, properties: prop({ mappa: 'la', partenza: 'nessuna' }) },
      { id: 2, name: 'p', type: 'personaggio', x: 5, y: 5, point: true, properties: prop({ id: 'sconosciuto' }) },
      { id: 3, name: 'x', type: 'tesoro', x: 5, y: 5, point: true },
      { id: 4, name: '', type: 'innesco', x: 5, y: 5, point: true, properties: prop({ scena: 's1' }) },
    ], { infinite: true, tilesets: [{ firstgid: 1, source: 'esterno.tsx' }], properties: prop({ musica: 'zz' }) }), RIF);
    expect(p).toEqual(expect.arrayContaining([
      expect.stringContaining('infinita'), expect.stringContaining('incorporato'), expect.stringContaining('musica'),
      expect.stringContaining('partenza'), expect.stringContaining('non ha la partenza "nessuna"'), expect.stringContaining('sconosciuto'),
      expect.stringContaining('classe sconosciuta'), expect.stringContaining('serve un nome'), expect.stringContaining('rettangolo'),
    ]));
  });

  it('percorso del tileset rispetto a public/', () => {
    expect(risolvi('mappe/prova.tmj', '../grafica/tileset.png')).toBe('grafica/tileset.png');
    expect(risolvi('mappe/sotto/a.tmj', './t.png')).toBe('mappe/sotto/t.png');
    expect(chiaveTileset('mappe/a.tmj', '../grafica/t.png')).toBe('tileset:grafica/t.png');
  });

  it('il flag di un innesco "una volta" dipende da mappa e nome', () => {
    expect(flagInnesco('m', 'n')).not.toBe(flagInnesco('m2', 'n'));
  });
});

describe('movimento libero', () => {
  const nessuno = { su: false, giu: false, sinistra: false, destra: false };
  it('in diagonale non si va più veloci', () => {
    const v = velocita({ ...nessuno, su: true, destra: true }, 100);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(100);
    expect(velocita({ ...nessuno, destra: true }, 100)).toEqual({ vx: 100, vy: 0 });
    expect(velocita({ ...nessuno, destra: true, sinistra: true }, 100)).toEqual({ vx: 0, vy: 0 });
  });

  it('la direzione dello sprite non sfarfalla in diagonale', () => {
    expect(direzioneDa(1, 0, 'giu')).toBe('destra');
    expect(direzioneDa(1, 1, 'giu')).toBe('giu');
    expect(direzioneDa(1, 1, 'destra')).toBe('destra');
    expect(direzioneDa(0, 0, 'su')).toBe('su');
  });

  it('punto davanti e direzione verso un punto', () => {
    expect(puntoDavanti(10, 10, 'sinistra', 5)).toEqual({ x: 5, y: 10 });
    expect(direzioneVerso(-3, 1)).toBe('sinistra');
    expect(direzioneVerso(0, -4)).toBe('su');
  });
});

describe('libri del mondo', () => {
  const f = { libri: { a: { titolo: 'A', autore: null, genere: 'mito', pagine: ['x'] }, b: { titolo: 'B', autore: 'qualcuno', genere: 'diario', pagine: ['y'] } } };
  it('raccogliere aggiunge una volta sola, nell\'ordine in cui si trova', () => {
    const arch: string[] = [];
    expect(raccogli(arch, 'b')).toBe(true);
    expect(raccogli(arch, 'a')).toBe(true);
    expect(raccogli(arch, 'b')).toBe(false);
    expect(elencoArchivio(arch, f).map((x) => x.id)).toEqual(['b', 'a']);
    expect(elencoArchivio(['a', 'perso'], f).map((x) => x.id)).toEqual(['a']);
  });
  it('controlli sul file', () => {
    expect(problemiLibri(f)).toEqual([]);
    expect(problemiLibri({ libri: { x: { titolo: '', autore: 3, genere: 'mito', pagine: [] } } })).toHaveLength(3);
  });
});

describe('personaggi', () => {
  it('la prima voce con condizione vera decide cosa dice', () => {
    const p = { nome: 'P', sprite: 's', parla: [{ se: { flag: 'dopo' }, dialogo: 'd2' }, { dialogo: 'd1' }] };
    expect(cosaDice(p, { flag: {}, libri: [], livello: 1 })).toEqual({ dialogo: 'd1', scena: undefined });
    expect(cosaDice(p, { flag: { dopo: true }, libri: [], livello: 1 })).toEqual({ dialogo: 'd2', scena: undefined });
    expect(cosaDice({ nome: 'P', sprite: 's' }, { flag: {}, libri: [], livello: 1 })).toBeNull();
  });
});

describe('riposo sulla mappa', () => {
  const kit = leggi('data/liv_kit.json'), cr = leggi('data/crescita.json');
  it('PV pieni; la Linfa si riempie solo con il Flusso attivo', () => {
    const s = { ...schedaNuova(), hp: 10, linfa: 20 };
    riposaScheda(kit, cr, s, false);
    expect(s).toMatchObject({ hp: 220, linfa: 20 });
    riposaScheda(kit, cr, s, true);
    expect(s).toMatchObject({ hp: 220, linfa: 100 });
  });
  it('senza Flusso e senza scontri, la Linfa resta quella di partenza', () => {
    const s = schedaNuova();
    riposaScheda(kit, cr, s, false);
    expect(s.linfa).toBeNull();
  });
});

describe('i file di dati della Fase 2 sono coerenti', () => {
  const FM = leggi('data/mappe.json'), man = leggi('data/risorse.json');
  const nomi = (o: Record<string, object>) => Object.keys(o);
  const dialoghi = nomi(leggi('data/dialoghi.json').dialoghi), scene = nomi(leggi('data/scene.json').scene);
  const libri = nomi(leggi('data/libri.json').libri), personaggi = nomi(leggi('data/personaggi.json').personaggi);
  const partenze = Object.fromEntries(Object.entries(FM.mappe as Record<string, { file: string }>).map(([id, m]) =>
    [id, leggiMappa(leggi(m.file)).oggetti.filter((o) => o.tipo === 'partenza').map((o) => o.nome)]));

  it('mappe', () => {
    for (const [id, m] of Object.entries(FM.mappe as Record<string, { file: string }>))
      expect(problemiMappa(leggi(m.file), { tile: 32, personaggi, libri, scene, brani: nomi(man.audio), partenze }), id).toEqual([]);
    expect(partenze[FM.inizio.mappa]).toContain(FM.inizio.partenza);
  });
  it('personaggi, dialoghi, scene, libri, risorse', () => {
    expect(problemiPersonaggi(leggi('data/personaggi.json'), { dialoghi, scene, immagini: nomi(man.immagini) })).toEqual([]);
    expect(problemiDialoghi(leggi('data/dialoghi.json'), personaggi)).toEqual([]);
    expect(problemiScene(leggi('data/scene.json'), { dialoghi, incontri: nomi(leggi('data/nemici_prova.json').incontri), brani: nomi(man.audio), libri, mappe: nomi(FM.mappe) })).toEqual([]);
    expect(problemiLibri(leggi('data/libri.json'))).toEqual([]);
    expect(problemiManifest(man, [
      'liv_spalle', 'umanoide', 'creatura', 'ritratto_liv', 'ritratto_umanoide', 'ritratto_creatura', 'goccia', 'goccia_vuota',
      'liv_mappa', 'png_mappa', 'libro', 'giaciglio', 'segnale',
    ])).toEqual([]);
  });
  it('nei testi di gioco non compaiono parole vietate', () => {
    const vietate = /\b(elf[oi]|nan[oi]|mana|magia|magic[oh]e?)\b/i;
    for (const f of ['dialoghi', 'libri', 'personaggi', 'scene', 'testi_interfaccia', 'mappe'])
      expect(JSON.stringify(leggi(`data/${f}.json`)), f).not.toMatch(vietate);
  });
});
