import Phaser from 'phaser';
import { problemiKit, type KitLiv } from '../core/dati';
import { archivioBrowser } from '../core/archivio';
import { Salvataggi } from '../core/salvataggio';

/**
 * Fase 0: carica i dati da file, apre il salvataggio e mostra lo stato delle fondamenta.
 * Tasti: S = aggiunge 1 allo squarcio e salva (prova di persistenza), R = azzera il salvataggio.
 * Questa schermata è di servizio: sparirà quando arriverà la schermata del titolo.
 */
export class ScenaAvvio extends Phaser.Scene {
  constructor() { super('avvio'); }

  preload() {
    this.load.json('prova', 'data/prova.json');
    this.load.json('kit', 'data/liv_kit.json');
  }

  create() {
    const prova = this.cache.json.get('prova') as { titolo: string; righe: string[] } | undefined;
    const kit = this.cache.json.get('kit') as KitLiv | undefined;
    const problemi = problemiKit(kit);
    const salvataggi = new Salvataggi(archivioBrowser());
    let { dati, esito } = salvataggi.carica();
    let stato: string = esito;

    const stile = { fontFamily: 'monospace', fontSize: '10px', color: '#efe4d0' };
    this.add.text(16, 14, prova?.titolo ?? 'Dati di prova NON caricati', { ...stile, fontSize: '16px', color: '#e8a33a' });
    const testo = this.add.text(16, 42, '', { ...stile, lineSpacing: 4 });

    const aggiorna = () => {
      const righe = [
        ...(prova?.righe ?? []),
        '',
        `Phaser ${Phaser.VERSION}`,
        kit ? `Kit di Liv: ${problemi.length ? 'ERRORI → ' + problemi.join('; ') : 'caricato e valido'}` : 'Kit di Liv: NON caricato',
        kit && !problemi.length ? `  Liv: PV ${kit.liv.hp_max}, attacco ${kit.liv.atk}, velocità ${kit.liv.spd}, linfa ${kit.liv.linfa_start}/${kit.liv.linfa_max}` : '',
        `Salvataggio: ${salvataggi.persistente ? 'nel browser' : 'solo in memoria (il browser non lo permette)'} · ${stato}`,
        `  squarcio (nascosto al giocatore): ${dati.squarcio}`,
        '',
        'S: squarcio +1 e salva     R: azzera il salvataggio',
      ];
      testo.setText(righe.join('\n'));
    };
    aggiorna();

    this.input.keyboard?.on('keydown-S', () => {
      dati.squarcio += 1;
      stato = salvataggi.salva(dati) ? 'salvato' : 'NON salvato';
      aggiorna();
    });
    this.input.keyboard?.on('keydown-R', () => {
      salvataggi.cancella();
      ({ dati, esito } = salvataggi.carica());
      stato = 'azzerato';
      aggiorna();
    });
  }
}
