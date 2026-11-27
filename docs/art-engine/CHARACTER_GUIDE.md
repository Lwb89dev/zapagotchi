# Modellazione del personaggio

`art-engine/blender/render_character.py` ricostruisce il modello da coordinate, profili trasversali e piume arcuate. Il corpo e la testa sono loft con più sezioni, il collo è una superficie continua con pesi ripartiti sulla catena di tre ossa. Ali, coda, occhi, becco, arti e dita hanno controlli propri. La gamba usa una soluzione a due segmenti con appoggio controllato dall'animazione. La posizione delle mesh e la camera sono in unità Blender.

Per modificare il corpo, cambia i profili in `build_mesh` mantenendo la continuità con il primo segmento del collo. Usa `NECK` sia per il profilo della sezione sia per il rig. Le piume di volo hanno orientamento, larghezza, curvatura e materiale indipendenti. La densità di copertura dell'ala è un parametro in `config/ostrich-adult.json`. Le palette di base sono in `C`; valuta attraverso la stessa luce a tre punti e con un'esposizione costante.

```sh
cd art-engine
npm run art:character -- --stage adult --animation idle --size 128 --out output/adult-review
npm run art:preview -- --out output/adult-review --serve
```

Per un nuovo stadio, definisci un profilo con sagoma, scala, geometria e accessori. Mantieni le ossa e i pivot condivisi dove le proporzioni lo consentono. Aggiungi una ricetta con ID stabile e verifica il riferimento nel catalogo Flutter senza cambiare le soglie XP. L'adulto è l'unico stadio esportabile al momento. Uovo, schiusa e guscio richiedono un generatore separato con maschere delle fratture condivise tra pose.
