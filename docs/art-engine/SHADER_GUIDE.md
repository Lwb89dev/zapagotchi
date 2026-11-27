# Luce, meteo e shading

I materiali generati includono ombra e ampiezza cromatica di base. `lib/graphics/zae_lighting.dart` applica alla scena forestale una risposta RGB per ciascuna fase esistente e attenua la luce con pioggia e temporale. La luce locale del cristallo rimane indipendente dalla tinta di scena. L'ombra di contatto del pet risponde all'altezza della traversata. Il buio conserva lift blu e una lettura della vegetazione. La selezione di fase conserva la UI esistente.

Per cambiare atmosfera, prova le stesse scene in luce chiara, notte, pioggia e neve, annotando clipping e leggibilità. Evita filtri sull'intero frame corrente quando si può risolvere la luce nel pass statico. Il colore dell'asset resta lossless e il pet mantiene campionamento pixel-perfect. Nei profili Linux con raster software si è misurato il costo effettivo del compositor. `lib/scene_rendering.dart` continua a governare pioggia e neve dal tempo della simulazione, con cappe procedurali sugli oggetti del bosco.

Il backend di questo slice è Canvas e `ColorFilter`. I canali normal/height dell'authoring preparano shader specializzati, ma il bundle non include ancora `FragmentProgram`, riflessi d'acqua o illuminazione normal-mapped. Per introdurre uno shader, definisci uniformi e dipendenze dalla camera e ricalibra le misure profile sulle piattaforme reali.
