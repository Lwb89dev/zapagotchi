# Visual QA

## Metodo

Tavole originali esaminate per tutti i 14 habitat, incluse sei fasi ciascuno, e per i sette stadi con le tavole di pose, interazioni e props. Sono state ispezionate anche le precedenti varianti di struzzo, guscio e pose con chroma key, i due effetti di movimento e i riferimenti meteorologici. La lettura dei quadri e delle palette è in [ART_BIBLE.md](ART_BIBLE.md).

Per il primo slice, `npm run art:preview` genera i confronti e i fogli PNG, una GIF per clip, oltre alle tavole di materiale e props. Il target Flutter separato salva la scena effettiva in landscape e portrait con illuminazione diurna e notturna, neve e personaggio adulto. Queste catture sono sotto `art-engine/output/review/runtime` se il target ha ricevuto `--capture`.

## Risultati osservati

- **Struzzo adulto.** Il primo render appariva troppo pastello e la coda chiara era quasi orizzontale. Il ventaglio incurvato, le penne sovrapposte, la pettorina più leggibile, il viola più saturo e i piedi separati migliorano la silhouette. I fogli di walk e run mostrano l'alternanza tra contatto e volo. Sleep ripiega testa e collo sul corpo. Peck esponeva tagli al bordo destro prima che si allargasse l'inquadratura. Il compilatore ora verifica margini e pivot per ogni posa. Wing touch apre l'ala verso il lato visibile. Il profilo è più sottile dell'originale e il becco meno espressivo.
- **Risoluzione.** Provati 64, 96, 128, 192 e 256 pixel sullo stesso idle CPU. Il confronto alla stessa altezza mostra perdita del riflesso dell'occhio e delle separazioni delle piume a 64 e 96. A 192 e 256 i dettagli aumentano anche nei bordi, mentre 128 conserva gruppi di pixel leggibili e produce circa un terzo dei byte dell'idle a 256. La tela a 128 resta il riferimento per il primo slice.
- **Bosco.** La seconda composizione separa i tronchi lontani, amplia il sentiero e illumina gradualmente la radura con raggi obliqui. Gli oggetti mantengono silhouette riconoscibili, con corteccia, cappelli viola e facce del cristallo. La cattura in Flutter ha rivelato un tronco cavo sollevato rispetto alla radura. Dopo la correzione dell'orizzonte e della sponda, il tronco poggia sul bordo del terreno in landscape e portrait. La vegetazione resta più rada e i fianchi delle pietre hanno un aspetto più stilizzato rispetto alle tavole originali.
- **Notte e neve.** Le masse restano leggibili in blu e il cristallo mantiene una piccola emissione locale. La prima cattura ha evidenziato che i depositi legacy sembravano ellissi sospese. Le cappe procedurali ora seguono l'alpha sulle superfici superiori dei tre props e della cresta del pet in posa di riposo. I fiocchi, gli impatti e le pose durante il meteo seguono la simulazione esistente.
- **Golden.** I buffer RGBA del bosco, del terreno, dei tre props, di una cappa e dell'atlante idle sono fissati in `art-engine/tests/fixtures/reviewed-pixels.json`. Il test confronta i pixel decodificati dal WebP lossless a livello di pixel. I golden a livello di scena sui vari backend, i golden per uovo e gli altri habitat sono aperti.

Questo controllo è una revisione del primo slice sperimentale. La qualità artistica e la parità risultano parziali e la verifica visiva sul telefono resta aperta.
