// Fall 0 · „Nachtschicht“ — Inhalt des ersten Falls von „Der neunte Anrufer“.
// Alle Personen, Firmen und Behörden sind frei erfunden.
//
// Aufbau eines Falls:
//   NPCS    Figuren, die als Kachel in den Anruf kommen (Stimme per Sprachausgabe im Browser, Untertitel immer)
//   PAGES   Seiten der Akte. role = null sieht jeder, sonst nur diese Rolle.
//   PUZZLES Rätsel mit Frage, Hinweisen und SHA-256 der normalisierten Lösung (Salz 'fall0:'), damit sie nicht im Klartext steht.
//   SCRIPT  Ablauf als flache Liste von Schritten. Der Host arbeitet sie ab; die Position steht im Spielstand,
//           so kann jede andere Person übernehmen, wenn der Host auflegt.
// Platzhalter in Texten: {me} = eigener Codename, {time} = eigene Uhrzeit. Sie werden auf jedem Gerät einzeln ersetzt.

export const CASE = {
  id: 'fall0',
  title: 'Fall 0 · Nachtschicht',
  file: 'AZ 0-NS-1411',
  roles: {
    forensik: {name: 'Forensik', blurb: 'Du hast die technischen Auswertungen: Stimmanalyse, Netzmessungen.'},
    archiv: {name: 'Archiv', blurb: 'Du hast die Akten: Teilnehmerliste, Abschrift, Karten.'}
  }
}

export const NPCS = {
  sommer: {name: 'KHK H. Sommer', sub: 'Dezernat 0 · Leitung', ini: 'HS', look: 'calm', voice: {pitch: .85, rate: 1.04}},
  moewe: {name: 'Unbekannt', sub: 'Rufnummer unterdrückt', ini: '?', look: 'static', voice: {pitch: .45, rate: .86}},
  neun: {name: 'Teilnehmer 9', sub: 'nicht eingeladen', ini: '9', look: 'void', voice: {pitch: .1, rate: .78}},
  lena: {name: 'L. B.', sub: 'verschlüsselte Leitung', ini: 'LB', look: 'flicker', voice: {pitch: 1.1, rate: .96}}
}

export const PAGES = {
  fall: {title: 'Der Fall', role: null, html: `
    <p class="stamp">Wiederaufnahme · ${'AZ 0-NS-1411'}</p>
    <h3>Lena Brandt, 34, Investigativjournalistin</h3>
    <p>Am <b>14.11.2023</b> leitete Lena Brandt einen Videoanruf mit acht Personen. Thema: Hinweise auf gefälschte
    Studien zum Medikament <b>VX-12</b> der Velmont AG. Um 21:38 brach der Anruf ab. Seitdem ist Lena verschwunden.</p>
    <p>Die Aufnahme des Anrufs liegt uns vor. Die alte Auswertung fand nichts.</p>
    <p><b>Heute, 22:47 Uhr:</b> Lenas Konto war wieder online. Zum ersten Mal seit drei Jahren.</p>
    <p class="note">Ihr habt verschiedene Unterlagen. Redet miteinander: Niemand kann den Fall allein lösen.</p>`},

  stimmen: {title: 'Stimmanalyse', role: 'forensik', html: `
    <p class="stamp">Forensik · Aufnahme 14.11.2023</p>
    <p>Die Software hat 12 Redebeiträge ausgeschnitten. Pro Beitrag: Grundfrequenz der Stimme und Merkmale.
    Wer gesprochen hat, wurde damals nicht ausgewertet. Was gesagt wurde, steht in der Abschrift (Archiv).</p>
    <table><thead><tr><th>Beitrag</th><th>Zeit</th><th>Tonhöhe</th><th>Merkmale</th></tr></thead><tbody>
    <tr><td>S01</td><td>21:02:11</td><td>212 Hz</td><td>norddeutsch, Hamburger Färbung</td></tr>
    <tr><td>S02</td><td>21:04:40</td><td>104 Hz</td><td>rheinisch</td></tr>
    <tr><td>S03</td><td>21:07:02</td><td>188 Hz</td><td>berlinerisch</td></tr>
    <tr><td>S04</td><td>21:09:55</td><td>131 Hz</td><td>Standarddeutsch</td></tr>
    <tr><td>S05</td><td>21:12:30</td><td>167 Hz</td><td>schwäbisch</td></tr>
    <tr><td>S06</td><td>21:14:07</td><td>98 Hz</td><td>alemannisch (Schweiz), Hall, Wind im Hintergrund</td></tr>
    <tr><td>S07</td><td>21:16:48</td><td>219 Hz</td><td>schwedischer Akzent</td></tr>
    <tr><td>S08</td><td>21:19:21</td><td>141 Hz</td><td>bairisch</td></tr>
    <tr><td>S09</td><td>21:23:05</td><td>122 Hz</td><td>norddeutsch</td></tr>
    <tr><td>S10</td><td>21:27:44</td><td>209 Hz</td><td>norddeutsch, Hamburger Färbung</td></tr>
    <tr><td>S11</td><td>21:31:16</td><td>106 Hz</td><td>rheinisch, schnell</td></tr>
    <tr><td>S12</td><td>21:37:59</td><td>211 Hz</td><td>norddeutsch, Verbindung bricht ab</td></tr>
    </tbody></table>`},

  liste: {title: 'Teilnehmerliste', role: 'archiv', html: `
    <p class="stamp">Archiv · Anruf 14.11.2023, 21:00–21:38</p>
    <p>Acht Personen waren eingeladen und eingeloggt. Stimmen laut Zeugenaussagen:</p>
    <table><thead><tr><th>Name</th><th>Rolle</th><th>Stimme</th></tr></thead><tbody>
    <tr><td>Lena Brandt</td><td>Journalistin, Gastgeberin</td><td>hoch, Hamburgerin</td></tr>
    <tr><td>Dr. Jonas Kessler</td><td>Pharmakologe</td><td>sehr tief, aus Köln</td></tr>
    <tr><td>Mara Voss</td><td>Anwältin</td><td>eher hoch, Berlinerin</td></tr>
    <tr><td>Tarek Haddad</td><td>Datenanalyst</td><td>mittel, kein Dialekt</td></tr>
    <tr><td>Ilse Brenner</td><td>Ex-Mitarbeiterin Velmont</td><td>eher tief für eine Frau, aus Stuttgart</td></tr>
    <tr><td>Sofia Lindqvist</td><td>Übersetzerin</td><td>hoch, Schwedin</td></tr>
    <tr><td>Bernd Ahrens</td><td>Informant, Kamera aus</td><td>mittel, aus München</td></tr>
    <tr><td>Paul Jansen</td><td>Fotograf</td><td>mittel, aus Bremen</td></tr>
    </tbody></table>
    <p class="note">Acht Namen. Kein Schweizer darunter.</p>`},

  abschrift: {title: 'Abschrift', role: 'archiv', html: `
    <p class="stamp">Archiv · Abschrift ohne Sprecherzuordnung</p>
    <ul class="log">
    <li><b>21:02:11</b> „Danke, dass ihr alle da seid. Was wir heute besprechen, verlässt diesen Anruf nicht.“</li>
    <li><b>21:04:40</b> „Die Studie zu VX-12 wurde zweimal umgeschrieben. Ich habe beide Fassungen.“</li>
    <li><b>21:07:02</b> „Rechtlich ist das eindeutig. Aber nur, wenn die Originale auftauchen.“</li>
    <li><b>21:09:55</b> „Die Metadaten passen nicht. Jemand hat die Dateien am Wochenende geändert.“</li>
    <li><b>21:12:30</b> „Ich war elf Jahre bei Velmont. Ich weiß, wer die Freigabe unterschrieben hat.“</li>
    <li><b>21:14:07</b> „Wenn alles schiefgeht: Der Leuchtturm brennt noch. Sie weiß, was das heißt.“</li>
    <li><b>21:16:48</b> „Ich übersetze die schwedischen Protokolle bis Freitag.“</li>
    <li><b>21:19:21</b> „Seid vorsichtig. Die wissen schon von diesem Treffen.“</li>
    <li><b>21:23:05</b> „Ich habe Fotos vom Labor in Basel. Nachtschicht, ohne Genehmigung.“</li>
    <li><b>21:27:44</b> „Bernd, woher weißt du das?“</li>
    <li><b>21:31:16</b> „Wir sollten auflegen. Sofort.“</li>
    <li><b>21:37:59</b> „Da ist noch jemand in der Lei–“</li>
    </ul>`},

  ping: {title: 'Signal orten', role: 'forensik', html: `
    <p class="stamp">Forensik · Live-Messung</p>
    <p>Teilnehmer 9 läuft über drei unserer Netzknoten. Öffne die <b>Verbindungsdetails</b> auf seiner Kachel
    (das (i) oben rechts). Dort siehst du laufend die Laufzeit (Ping) zu jedem Knoten.</p>
    <p>Die Werte schwanken. Gib deinem Team die Zahlen durch. Wie man daraus einen Ort macht, steht in der Akte des Archivs.</p>`},

  knoten: {title: 'Netzknoten', role: 'archiv', html: `
    <p class="stamp">Archiv · Netztopologie Dezernat 0</p>
    <p><b>Faustregel:</b> Pro 50 km Entfernung kommt etwa 1 ms Laufzeit dazu, plus 3 ms Grundlast im Knoten.
    Schwankungen (Jitter) kommen immer <i>obendrauf</i>: Nur die niedrigsten Messwerte zählen.</p>
    <p>Entfernungen der möglichen Orte zu den Knoten (Luftlinie):</p>
    <table><thead><tr><th>Ort</th><th>Zürich</th><th>München</th><th>Stuttgart</th></tr></thead><tbody>
    <tr><td>Konstanz</td><td>60 km</td><td>190 km</td><td>130 km</td></tr>
    <tr><td>Lindau</td><td>100 km</td><td>150 km</td><td>160 km</td></tr>
    <tr><td>St. Gallen</td><td>65 km</td><td>180 km</td><td>165 km</td></tr>
    <tr><td>Basel</td><td>75 km</td><td>320 km</td><td>200 km</td></tr>
    <tr><td>Chur</td><td>95 km</td><td>210 km</td><td>230 km</td></tr>
    </tbody></table>`}
}

// Laufzeit-Minima, die die Forensik bei Teilnehmer 9 sieht (= St. Gallen: 3 + km/50)
export const PING_NODES = [['Zürich ZH-1', 4.3], ['München M-2', 6.6], ['Stuttgart S-3', 6.3]]

export const PUZZLES = {
  stimme: {
    q: 'Wer nicht auf der Liste steht, hat trotzdem gesprochen. Welches Schlüsselwort hat die neunte Stimme genannt?',
    ph: 'Schlüsselwort',
    hash: ['d6cce4fc7c8c7dfafd4d811eeef1c29d5c4442f417a99d328478c743c83c297b', '704546fe7cd8e4a521017d237dbda693af850d52b3599694248a068c28649e8b'],
    hints: [
      'Forensik: Lies dem Archiv Tonhöhe und Dialekt vor. Archiv: Ordnet jedem Beitrag eine Person zu.',
      'Ein Beitrag passt zu niemandem auf der Liste: sehr tief und Schweizer Dialekt. Welche Uhrzeit hat er?',
      'Beitrag S06 um 21:14:07. Was steht in der Abschrift zu dieser Zeit?'
    ]
  },
  ping: {
    q: 'Wo sitzt Teilnehmer 9?',
    ph: 'Ort',
    hash: ['438f0b9bfa38d54ca8e2b05dbf24534bf2f7c8bd04443d14db7c5e893e515257', '2c72953fe60ccfda78411a51605152e9ba2a8ad6da4a5c2dbda3bab289351b18'],
    hints: [
      'Forensik: Beobachte die Werte eine Weile und merk dir pro Knoten den niedrigsten.',
      'Archiv: Rechne für jeden Ort 3 + Entfernung ÷ 50. Beispiel Konstanz–Zürich: 3 + 60 ÷ 50 = 4,2 ms.',
      'Die Minima sind etwa 4,3 / 6,6 / 6,3 ms. Welcher Ort passt zu allen drei?'
    ]
  }
}

// Codes im Teilbild: Wer sie auf der Startseite eingibt, liest den Epilog.
export const CODES = {
  '4a39246aa57afbbde8b4a25decae5b392f6974f47fd6050b917190d8dd06cb09': 'licht',
  '21490ea450b19ef35c8c6527a97dd8814bfb7dee091d1164e798624c38e69d52': 'still'
}

export const ENDINGS = {
  licht: {
    title: 'Ausgang: LICHT',
    code: 'N9-LICHT',
    text: 'Ihr habt veröffentlicht. Die Originale zu VX-12 sind draußen, die Velmont AG steht still. Lena ist wieder verschwunden. Diesmal mit Absicht.',
    epilog: 'Drei Wochen später kommt ein Paket ohne Absender ins Dezernat. Darin: ein Leuchtturm aus Holz, kaum größer als ein Daumen. Im Sockel ein Zettel: „Danke. Es gibt noch einen zehnten.“ Fall 1 folgt.'
  },
  still: {
    title: 'Ausgang: STILL',
    code: 'N9-STILL',
    text: 'Ihr habt geschwiegen. Lena ist in Sicherheit, die Originale bleiben versiegelt. Die Velmont AG macht weiter, als wäre nichts gewesen.',
    epilog: 'Ein Jahr später ruft eine unterdrückte Nummer im Dezernat an. Niemand spricht. Nur Wind, und sehr weit weg ein Nebelhorn. Dann eine tiefe Stimme: „Er weiß jetzt, wer ihr seid.“ Fall 1 folgt.'
  }
}

// Schritte:
//  join/leave npc · say npc text · wait ms · unlock page · puzzle id · solved id (wartet)
//  knock npc (wartet aufs Reinlassen) · mutedSay npc text (spricht nur, solange alle stumm sind)
//  fx kind · vote · ending · snap (eigenes Kamerabild merken)
export const SCRIPT = [
  ['wait', 1500],
  ['snap'],
  ['join', 'sommer'],
  ['wait', 1200],
  ['say', 'sommer', 'Guten Abend, Nachtschicht. Danke, dass ihr so schnell da seid.'],
  ['say', 'sommer', 'Ich mache es kurz. Vor drei Jahren ist die Journalistin Lena Brandt nach einem Videoanruf verschwunden. Wir haben die Aufnahme. Die alte Auswertung fand nichts.'],
  ['say', 'sommer', 'Heute um 22 Uhr 47 war ihr Konto wieder online. Zum ersten Mal seit drei Jahren.'],
  ['unlock', 'fall'], ['unlock', 'stimmen'], ['unlock', 'liste'], ['unlock', 'abschrift'],
  ['say', 'sommer', 'Ich schicke euch die Unterlagen. Jeder bekommt andere. Ihr müsst sie zusammenlegen.'],
  ['say', 'sommer', 'In der Aufnahme sind acht Personen. Ich glaube, es haben neun gesprochen. Findet heraus, was die neunte Stimme gesagt hat.'],
  ['fx', 'ring'],
  ['say', 'sommer', 'Moment, das ist das Präsidium. Ich muss rangehen. Ihr schafft das.'],
  ['leave', 'sommer'],
  ['puzzle', 'stimme'],
  ['solved', 'stimme'],
  ['wait', 2500],
  ['knock', 'moewe'],
  ['join', 'moewe'],
  ['wait', 1500],
  ['say', 'moewe', 'Ihr habt den Leuchtturm gefunden. Dann hört mir jetzt genau zu.'],
  ['say', 'moewe', 'Ich rede nur, wenn keiner mithört. Schaltet alle eure Mikrofone aus. Alle.'],
  ['mutedSay', 'moewe', 'Gut. Ich war die neunte Stimme. Ich war nie eingeladen. Ich habe nur zugehört, um Lena zu schützen.'],
  ['mutedSay', 'moewe', 'Der Leuchtturm brennt noch heißt: Sie lebt. Ich habe sie in dieser Nacht rausgebracht.'],
  ['mutedSay', 'moewe', 'Einer der acht hat sie verraten. Und wer auch immer das war: Er hört heute wieder mit.'],
  ['mutedSay', 'moewe', 'Wenn er sich zeigt, findet heraus, wo er ist. Bevor er sie findet.'],
  ['leave', 'moewe'],
  ['wait', 3000],
  ['fx', 'glitch'],
  ['wait', 900],
  ['join', 'neun'],
  ['fx', 'glitch'],
  ['wait', 1200],
  ['say', 'neun', 'Guten Abend, {me}. Es ist {time} bei dir. Spät für einen Anruf.'],
  ['fx', 'mirror'],
  ['say', 'neun', 'Du sahst vorhin anders aus.'],
  ['say', 'neun', 'Ihr sucht Lena. Ich auch. Danke, dass ihr ihre alte Leitung geöffnet habt.'],
  ['unlock', 'ping'], ['unlock', 'knoten'],
  ['puzzle', 'ping'],
  ['solved', 'ping', {every: 40000, taunts: [
    'Ihr seid langsam, {me}.',
    'Ich bin näher an ihr als ihr an mir.',
    'Weißt du eigentlich, wer bei dir gerade mithört?',
    'Die Möwe hat euch nicht alles erzählt.'
  ]}],
  ['say', 'neun', 'St. Gallen. Gut gemacht. Dann wisst ihr jetzt auch, wie nah ich ihr bin.'],
  ['fx', 'glitch'],
  ['leave', 'neun'],
  ['wait', 3500],
  ['join', 'lena'],
  ['wait', 1500],
  ['say', 'lena', 'Hier ist Lena. Bitte legt nicht auf.'],
  ['say', 'lena', 'Ihr habt ihn geortet. Er ist keine zwanzig Minuten von mir entfernt. Ich muss weg.'],
  ['say', 'lena', 'Ich habe die Originale der Studie. Wenn ihr sie veröffentlicht, weiß jeder, was Velmont getan hat. Aber dann bin ich nirgends mehr sicher.'],
  ['say', 'lena', 'Wenn ihr schweigt, bin ich sicher. Und alles war umsonst. Ihr entscheidet. Zusammen.'],
  ['vote'],
  ['ending']
]
