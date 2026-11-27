# Art bible di Zapagotchi

Le tavole di riferimento sono le immagini già in `assets/habitats/hd2d/`, le corrispondenti tavole quantizzate e le sei fasi per habitat in `assets/32bit/habitats/hd2d/`. L'audit visivo ha confrontato tutte le 14 scene e le relative fasi su tavole di contatto, i fogli degli stadi e delle interazioni, gli overlay e gli FX. I duplicati Godot si riconoscono per hash. Il ritratto di riferimento adulto è anche in `assets/sprites/zapagotchi-turnaround-source.png`.

## Personaggi

Sagoma adulta con ventre ovale inclinato, petto avanti, collo a S, due gambe lunghe con articolazioni leggibili, becco moderatamente largo e tre dita grafiche. Testa grande, occhio nero puntato di crema, sopracciglio rialzato e ciuffo asimmetrico. La coda aperta e le punte avorio bilanciano il peso visivo della testa. Le piume si raggruppano e curvano lungo l'ala. Nella versione matura il collo e gli stinchi allungati dominano la verticale, mentre i primi stadi hanno un corpo compatto, grandi occhi e una base più larga. Legend porta occhiali scuri, catena e oro. Il guscio ha una base avorio con macchie poligonali viola nelle tavole correnti. La tavola più antica ha l'uovo interamente viola.

Rampe iniziali scuro → luce, da usare come famiglie di colore e calibrare sotto la luce del rig:

| Superficie | Rampa |
| --- | --- |
| Piume viola | `#201334 #402057 #623088 #8847B4 #AE66D4 #D694EB` |
| Conversione avorio per bargiglio di piume e coda | `#544060 #7E6689 #B79CBC #E4D1D8 #FFF1D9` |
| Becco, tarsi e dita | `#512938 #873743 #C85C37 #E99139 #FFBC58 #FFE0A0` |
| Guscio | `#604777 #9776BA #C7AEDB #E2D4E9 #F8EAD8` |
| Occhio | `#1A1128 #33234F #716385 #E9DFEA #FFF4E2` |

La luce arriva in alto a sinistra della proiezione del personaggio e separa guancia, fianco e ali con larghe masse cromatiche. Usare un solo pivot sotto il bacino e una sola camera per clip. Provare 64, 96, 128, 192 e 256 pixel di lato sullo stesso rig prima di scegliere. Alla scala di scena l'occhio deve conservare iride e riflesso, le dita una separazione leggibile, l'ala una prima fila distinta di penne. Evitare contorni neri continui, riflessi plastici larghi e trama di piume a puntini uniformi.

## Habitat

La radura o piazza centrale resta libera per il pet. Le forme grandi incorniciano la scena. Vegetazione sporadica e materiale definito a mezza distanza passano a silhouette a contrasto ridotto nel lontano. Le luci calde ritagliano i piani superiori, i lati e il contatto con il terreno prendono ombre colorate. All'alba le ombre sono lilla e le aperture pesca. Al tramonto il sole è ambra e le ombre marrone freddo. Di notte le superfici ricevono blu o indaco, con punti di luce locali, biforcazioni in silhouette e riflessi percepibili.

| Habitat | Composizione da conservare | Materiali e accenti |
| --- | --- | --- |
| Bosco | Grande albero radicato a sinistra, apertura luminosa posteriore a destra, sentiero erboso e pietre, fogliame scuro agli angoli | Corteccia bruna, sottobosco verde/muschio con viola, pietra ocra, cristalli violetto |
| Prato | Due grandi chiome ai lati, colline e margini di fiori bassi | Erba giallo-verde, ombra smeraldo, petali bianchi, blu e rosa |
| Dune | Pianura aperta con isolotti irregolari, formazioni appuntite in fondo a sinistra | Sabbia dorata, fessure viola bruno, fossili e pietre stratificate |
| Città | Terrazzo ricco di vasi; tetto rosso e muro a destra, skyline in lontananza | Pietra avorio rosata, tegole rame, fiori porpora |
| Mediterraneo | Ulivo storto a sinistra, muretto a secco e uliveto discendente | Terra cotta, calcare, foglie argentee |
| Villaggio alpino | Chalet e campanile attorno a una piazza, massiccio innevato e richiamo all'aurora | Neve blu in ombra, legno bruno, finestre ambra |
| Cucina del mulino | Finestra luminosa, forno laterale, piano calpestabile in legno | Rame, legno miele, pietra del forno e brace |
| Castello sul dirupo | Mercato basso, ponte arcato e torri che crescono a destra | Calcare, ardesia, stendardi blu e ocra |
| Santuario ellenico | Scalinata verso tempio alto a destra, cipressi verticali | Marmo crema, verdi grigi, fiori azzurri |
| Luna park | Ruota panoramica a sinistra, giostra a destra, piazza incorniciata | Oro antico, tele blu e porpora, lampadine calde |
| Lungofiume londinese | Passeggiata riflettente, orologio e lampioni, acqua e città lontane | Ferro scuro, lastricato umido, acqua azzurro grigia |
| Vigneti toscani | Filari diagonali, casolare e cipressi, prato libero | Foglie oliva, terracotta, grappoli viola |
| Cittadella andina | Scalinata e terrazzamenti a destra, profili rocciosi nella nebbia | Roccia grigia e muschio saturo, tessuti rossi |
| Terrazza parigina | Ringhiera a mezza distanza, fiume e torre sullo skyline, terrazzo aperto | Pietra crema, ferro e ardesia freddi, fiori pastello |

Prototipo bosco: canvas 480×480 per la scena quadrata, tela prop separata con aspect ratio originale di 1586:992. Materiali ricavati da ramp e campi di altezza, sentieri scanditi da lastroni con faccia superiore, bordo separato e ombra corta. La trama della corteccia segue la forma del ramo. Gli aggregati fogliari orientati vanno concentrati dove la scala li rende leggibili. Iniziare con le rampe moss `#172d31 → #839450`, soil `#30272d → #bb9b64`, bark `#211d2d → #8c6a49`, lilac `#302448 → #b493ca`; sulle aree illuminanti aggiungere calore senza levare separazione cromatica.

## Oggetti ed effetti

Gli overlay storici contengono tre silhouette principali per habitat. Nel bosco il cerchio di funghi ha cappelli violetti e lamelle fredde, il tronco ha il foro nel taglio di faccia, il cristallo ha piani ciano-viola e basamento di detriti scuri. I pivot seguono gli anchor del modello Flutter con verifica a ritaglio portrait e landscape. Texture trasparenti con ombra d'appoggio; espressione di ceramica, stoffa, corteccia, metallo e cristallo tramite risposta distinta alla luce e dettagli coerenti con il materiale.

Il meteo originale usa più ordini di scala: pioggia obliqua e schizzi corti, fiocchi con pochi riflessi forti, nebbia in filamenti dietro e davanti alla superficie. Il ninja solleva polvere avorio calda dalla corsia; il teletrasporto ha un nucleo chiaro piccolo, filamenti viola e ciano e scintille verticali. Gli effetti devono restare più tenui della silhouette attiva del pet.
