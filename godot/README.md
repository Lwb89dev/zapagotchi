# Godot habitat prototype

Questo è il primo slice Godot dell'ambiente: una scena 2D del bosco con
background, overlay degli oggetti specifici e Zapagotchi su quattro livelli di
profondità. I click/tap sugli oggetti generano eventi strutturati; i click sui
sentieri cambiano il livello del personaggio.

## Avvio locale

Installare Godot 4.x, poi aprire la cartella `godot/` nell'editor oppure usare:

```text
godot --editor --path godot
```

Il binario Godot non è presente nel toolchain corrente, quindi questa scena è
stata preparata ma non ancora eseguita qui.

## Contratto eventi

Flutter invierà al nodo `FlutterBridge` un Dictionary equivalente a:

```json
{
  "habitat": "forest",
  "weather": "clear",
  "dayPhase": "day",
  "petDepth": 4,
  "object": null
}
```

Le azioni transienti possono essere inviate con `play_action` e `action` pari
a `jump`, `somersault`, `teleport` o `ninja`; `targetX` è opzionale per il
teletrasporto. Nella scena Godot i tasti `1`, `2`, `3`, `4` richiamano le stesse
azioni per il test manuale.

Godot restituisce eventi con `type` `interaction` o `depth_changed`. Il tap su
un livello seleziona casualmente una delle quattro azioni di movimento. Il bridge
nativo Android/iOS potrà inoltrarli al `MethodChannel` Flutter senza legare la
logica della scena alla UI Flutter.

## Asset

Il prototipo usa una copia minimale degli asset 32-bit del bosco. Quando la
scena sarà approvata, il pacchetto Godot verrà esteso alle altre 13
ambientazioni mantenendo lo stesso manifest di profondità e oggetti.
