Bitburner Darknet

Passwörter knacken im Dark Net (ab Patch 3.0)

# Inhaltsverzeichnis

Inhaltsverzeichnis 1

Zugang zum Darkweb 2

BitNode 15 und Source-File 15 3

Die Netzwerk-Topologie 3

Manuelle Vorgehensweise: Was kann man ohne Code machen? 4

Ohne Skript mit einem Server verbinden 4

Dateien auf dem Server 4

Terminal-Befehle zur Analyse 4

Grenzen der manuellen Vorgehensweise 5

Passwort-Eingabe und Eigenschaften eines Servers 5

Übersicht wichtiger Befehle der Darknet-API 5

Reichweite der Befehle 6

Fehlercodes der Darknet-API 7

Begriffsverzeichnis 8

Offizielle Überlegungen zum Skript-Design 9

Das Darknet verändert sich 9

Das Netzwerk ist schwer zu durchqueren 10

Viel RAM, aber schwer zugänglich 10

Das Darknet als Datenquelle 10

Durch das Darknet navigieren mit ns.dnet.probe() 10

Serverzugriff erhalten 11

Server knacken mit ns.dnet.authenticate() und ns.dnet.heartbleed() 11

Server verändern mit ns.exec() und ns.scp() 13

Server ausbeuten mit ns.dnet.openCache() und ns.dnet.phishingAttack() 13

RAM freigeben mit ns.dnet.memoryReallocation() 14

Server stabilisieren mit ns.dnet.setStasisLink() 14

Backdoors und ns.dnet.getDarknetInstability() 15

Server versetzen mit ns.dnet.induceServerMigration() 15

Aktienvolatilität erhöhen mit ns.dnet.promoteStock() 15

Modelle und Lösungswege 16

1\. Die Lösung steht im Klartext 16

2\. Passwort steht in einem Wörterbuch 16

3\. Das Data-Feld muss bearbeitet werden 17

4\. Passwort raten und auf Rückmeldung reagieren 17

Übersicht der Modelle 19

Mensch gegen Computer: Lösungsstrategien 20

Das Labyrinth am Ende des Darkwebs 22

Wie ein Mensch das Labyrinth löst 22

Wie ein Computer das Labyrinth löst 22

Welche Informationen erhält eine KI? 23

Lerninhalt 23

Aktueller Stand 23

Das eigene Skript 23

Bekanntes Problem: Performance 23

Nächste Schritte 23

# Zugang zum Darkweb

Das Dark Net ist mehr als ein Spielmodus: Hinter jedem Passwort-Rätsel steckt eine echte Methode oder Schwachstelle aus der IT-Sicherheit, etwa Wörterbuchangriffe, Buffer Overflows oder die binäre Suche. Wer die Aufgaben löst, lernt nebenbei, wie Angreifer vorgehen und warum schwache Passwörter und fehlerhafte Programme gefährlich sind. Deshalb steht in dieser Anleitung bei vielen Modellen auch, was dahintersteckt. Der Schwerpunkt liegt auf den Passwort-Rätseln; das Skripting des Netzwerks wird nur kurz erwähnt. Das Darknet gibt es erst seit Version 3.0.0 (1. Mai 2026). Diese Anleitung stützt sich auf den Stand von Version 3.0.2 (30. November 2026); spätere Änderungen sind nicht berücksichtigt.

Das „Dark Net“ ist ein „dunkles“ Netzwerk, das schon lange Gerüchte umgibt: schneller Reichtum und geheime Augmentationen, aber auch Risiken. Mit dem richtigen Know-how kann man dort in weniger gut gesicherte Computer eines unregulierten Netzwerks eindringen. Zugang erhält der Spieler, sobald er DarkscapeNavigator.exe besitzt. Diese Datei kauft er entweder beim TOR-Router (im Terminal) oder an einem zwielichtigen Ort in Chongqing, dem „Shadowed Walkway“. Das Source-File von BitNode 15 schaltet den TOR-Router und DarkscapeNavigator.exe dauerhaft frei (siehe unten).

# BitNode 15 und Source-File 15

BitNode 15 vergrößert das Darknet und macht es tiefer. Damit steigt das Belohnungspotenzial: Es gibt mehr Server, also mehr Gelegenheiten für Caches, und mehr RAM, um phishingAttack() für Geld und promoteStock() für Aktien mit guter Prognose zu nutzen. Das Source-File dieses BitNodes bringt diese Vorteile:

-   Der TOR-Router und DarkscapeNavigator.exe sind dauerhaft freigeschaltet, und das vollständige Dark Web steht in allen BitNodes offen.
-   Das eigene Charisma erhöht Gehalt und Ansehen im Beruf und beschleunigt die Authentifizierung.
-   Das Charisma erhöht außerdem das Ansehen bei Fraktionsarbeit sowie Erfahrung und Geld aus .cache-Dateien.
-   Schon die erste Stufe erlaubt es, über das Darknet in allen BitNodes (außer BN8) The Red Pill aus dem letzten Labor zu holen. Das geht teilweise schneller als über Daedalus.

Die Dokumentation warnt allerdings: Das tiefe Darknet und die vielen verschiedenen Rätsel machen BitNode 15 zu keinem einfachen BitNode. Man sollte die Grundversion zuerst in anderen BitNodes ausprobieren, um ein Gefühl dafür zu bekommen.

# Die Netzwerk-Topologie

Anders als das klassische Bitburner-Netzwerk verändert sich das Darknet ständig. Eine Oberfläche zeigt die Netzwerk-Topologie an; als Ausgangspunkt dient der Server „darkweb“, auf den der Spieler von Anfang an Zugriff hat. Um Zugang zu weiteren Servern zu erhalten, muss er herausfinden, mit welchem Passwort der jeweilige Server geschützt ist. Ein Klick auf einen Server öffnet eine Karteikarte mit Informationen. Laut offizieller Dokumentation gilt für das Netzwerk:

-   **Veränderlich:** Server starten neu, ändern ihre Position oder ihre Verbindungen zu anderen Servern oder gehen dauerhaft offline.
-   **Kein einfacher Baum:** Das Netzwerk enthält Schleifen, Rückwege (Backtracks) und getrennte Inseln aus Servern, die man erkunden muss.
-   **Eingeschränkte Reichweite:** Wegen der ständigen Änderungen ist Kommunikation über große Entfernungen schwierig oder unmöglich.
-   **Authentifizierte Sitzung nötig:** Mit Servern kann man nur interagieren oder sie verändern, wenn das eigene Skript in einer authentifizierten Sitzung läuft. Dafür muss man meist direkt benachbart verbunden sein.
-   **Skripte bewegen sich selbst:** Skripte müssen sich bereitstellen (deploy), umsehen (probe), umherwandern (roam) und sich selbst vervielfältigen (duplicate), denn Server sind oft vom bekannten Rest des Darknets völlig abgeschnitten.
-   **Mitfahren:** Manchmal gelangt man in tiefere Bereiche nur, wenn man bei einem Server „mitfährt“, während dieser an einen anderen Ort wechselt.

# Manuelle Vorgehensweise: Was kann man ohne Code machen?

Sobald man Zugang zum Dark Net hat, kann der Spieler in der Seitenleiste die Dark-Net-Oberfläche öffnen. Dort sieht man die Netzwerk-Topologie. Ganz oben steht der Server „darkweb“, der direkt mit einigen anderen Servern verbunden ist. Klickt der Spieler auf einen beliebigen Server, öffnet sich ein Fenster, in dem er sich auf verschiedene Arten Zugang verschaffen muss. Hat man einen Server geknackt, werden weitere Informationen zu diesem Server sichtbar. Lesbare und ausführbare Dateien werden farblich hervorgehoben.

## Ohne Skript mit einem Server verbinden

1.  Man muss sich auf dem Server home befinden.
2.  Man gibt zunächst connect darkweb ein.
3.  Man klickt auf den gewünschten Server und anschließend im geöffneten Fenster auf den Namen des Servers. Dadurch wird der Name kopiert.
4.  Nun kann man sich mit einem Server verbinden, der mit dem darkweb verbunden ist und dessen Passwort bereits geknackt wurde.

## Dateien auf dem Server

Auf den Servern können sich verschiedene Dateien befinden:

-   \*.lit und \*.txt – lesbare Dateien. Mit cat (Name der Datei) liest man sie, mit nano (Name der Datei) öffnet man sie.
-   \*.cache – ausführbare Dateien. Sie müssen mit run (Name der Datei) ausgeführt werden.

## Terminal-Befehle zur Analyse

Was man als Spieler im Terminal tun kann, entspricht dem, was man auch in normalen Netzwerken tun kann: gängige Linux-Befehle, die meist nur dazu dienen, ein System zu analysieren. Beispiele:

-   ls -l – zeigt die Dateien im Terminal an.
-   free – gibt Informationen darüber aus, wie der Arbeitsspeicher (RAM) genutzt wird.

## Grenzen der manuellen Vorgehensweise

Der Spieler kann auch ohne Skript bis in die tiefste Schicht des Dark Nets vordringen. Das kann jedoch sehr umständlich werden. Außerdem hat man als Spieler nicht die Möglichkeit, bestimmte Befehle der Darknet-API direkt auszuführen.

# Passwort-Eingabe und Eigenschaften eines Servers

Auf der Karteikarte gibt es ein Eingabefeld für das Passwort. Nach der Eingabe erscheint in einem Textfeld eine Rückmeldung, ob das Passwort falsch oder richtig war; dort stehen häufig auch Hinweise. Neben dem Eingabefeld befindet sich eine Liste mit folgenden Eigenschaften:

-   **Hint** – genauere Details zum Passwort
-   **Length** – Länge des Passworts
-   **Format** – legt fest, ob das Passwort nur Zahlen, nur Buchstaben oder beides enthalten kann
-   **Model** – sagt, welcher Lösungsweg gefragt ist
-   **Data** – nur bei bestimmten Modellen vorhanden

# Übersicht wichtiger Befehle der Darknet-API

Die folgende Übersicht orientiert sich an der Kurzfassung der offiziellen Dokumentation (Executive Summary) der Darknet-API. Alle Methoden gehören zum Namensraum ns.dnet. Methoden mit vorangestelltem await arbeiten asynchron und müssen mit await aufgerufen werden.

-   ns.dnet.getServerDetails(hostname) – Gibt den Passwort-Hinweis und das Passwort-Format eines Servers zurück. Zusätzlich zeigt sie an, ob der Server offline oder mit dem aktuellen Server verbunden ist.
-   ns.dnet.probe() – Findet die Darknet-Server, die direkt mit dem Server verbunden sind, auf dem das Skript läuft. Damit lassen sich Ziele zum Knacken finden, auf die das eigene Skript kopiert werden kann.
-   await ns.dnet.authenticate(hostname, password) – Prüft ein Passwort für einen Server, der direkt mit dem Server des Skripts verbunden ist. Bei einem richtigen Passwort erhält man Administratorzugriff. Anschließend können mit ns.exec() und ns.scp() Skripte auf den Server verschoben werden.
-   await ns.dnet.heartbleed(hostname) – Liest die Logs eines Servers aus, nachdem Passwörter ausprobiert wurden. Manche Server liefern in den Logs notwendige Hinweise oder interaktive Rückmeldungen.
-   ns.dnet.connectToSession(hostname, password) – Meldet sich mit einem bereits bekannten Passwort aus der Ferne bei einem Darknet-Server an. Das ist erforderlich, um Dateien mit ns.scp() ohne direkte Verbindung zu übertragen.
-   ns.dnet.memoryReallocation(hostname) – Gibt blockierten RAM auf einem Zielserver frei. Die Menge des blockierten RAMs steht in den Serverdetails (ns.dnet.getServerDetails) oder lässt sich mit ns.dnet.getBlockedRam(hostname) abrufen.
-   ns.dnet.openCache(fileName) – Öffnet \*.cache-Dateien auf Darknet-Servern. Der Inhalt kann sehr wertvoll sein, zum Beispiel Programme, Aktien und Geld.
-   ns.dnet.phishingAttack() – Startet Angriffe, die Geld oder gelegentlich \*.cache-Dateien erzeugen. Die Erfolgschance steigt mit Charisma und Erfolgsquote bei Verbrechen, die Geldmenge mit der Zahl der Threads. Läuft nur auf Darknet-Servern.
-   ns.dnet.setStasisLink(boolean) – Fixiert einen Darknet-Server an seiner Position. Er bewegt sich dann nicht mehr und geht nicht offline. Zusätzlich kann man mit ns.exec() aus der Ferne Skripte auf dem Server ausführen.
-   ns.dnet.induceServerMigration(hostname) – Zielt auf einen verbundenen Server. Bei ausreichend häufiger Anwendung zwingt sie ihn, an einen neuen Ort im Darknet zu wechseln.
-   ns.dnet.promoteStock(stockSymbol) – Erhöht per Propaganda die Volatilität der gewählten Aktie. Dadurch können sich die möglichen Gewinne beim Handel mit dieser Aktie erhöhen.

# Reichweite der Befehle

Im Darknet kommt es oft darauf an, ob ein Server direkt mit dem aktuellen Server verbunden ist. Die Tabelle zeigt, welche Befehle über jede Entfernung funktionieren und welche eine direkte Verbindung brauchen. Sie beruht auf der offiziellen API-Dokumentation.

| Befehl | Reichweite | Voraussetzung |
| --- | --- | --- |
| **ns.dnet.authenticate()** | nur direkt verbunden | Passwort; liefert eine Session |
| **ns.dnet.heartbleed()** | nur direkt verbunden | Charisma mindestens so hoch wie die Anforderung des Servers |
| **ns.dnet.memoryReallocation()** | nur direkt verbunden | Server bereits authentifiziert; ohne Angabe wirkt sie auf den eigenen Server |
| **ns.dnet.induceServerMigration()** | nur direkt verbunden | Ziel nicht stationär und nicht der eigene Server |
| **ns.dnet.probe()** | nur Nachbarn des aktuellen Servers | – |
| **ns.dnet.connectToSession()** | jede Entfernung | Passwort bekannt, irgendein Skript hat sich zuvor authentifiziert |
| **ns.scp()** | jede Entfernung | Ziel braucht eine Session; die Quelle hat keine Anforderungen |
| **ns.exec()** | direkt verbunden, Backdoor oder Stasis-Link | zusätzlich eine Session auf dem Ziel |
| **ns.dnet.getBlockedRam()** | jede Entfernung | keine Session nötig |
| **ns.dnet.openCache()** | nur aktueller Server | .cache-Datei liegt dort |
| **ns.dnet.setStasisLink()** | nur aktueller Server | freier Platz im Stasis-Link-Limit |
| **ns.dnet.phishingAttack()** | nur aus Skripten auf Darknet-Servern | – |
| **ns.dnet.promoteStock()** | nicht angegeben | TIX-API-Zugang |

Für ns.dnet.getServerDetails() nennt die Dokumentation keine Einschränkung der Reichweite. Ohne Angabe wirkt die Methode auf den eigenen Server. Eine Session gilt immer nur für die Skriptinstanz (PID), die sie aufgebaut hat.

## Fehlercodes der Darknet-API

Viele Darknet-Methoden liefern ein Ergebnis mit einem Statuscode. Er hilft beim Suchen von Fehlern im Skript:

| Code | Bedeutung |
| --- | --- |
| **200** | Erfolg |
| **351** | Direkte Verbindung nötig: Der Zielserver ist nicht direkt mit dem aktuellen Server verbunden. Ursache kann ein falscher Name oder eine Änderung im Netz sein. |
| **401** | Authentifizierung fehlgeschlagen: Das Passwort ist falsch. |
| **403** | In der Doku nicht erklärt (Name: „Forbidden“). |
| **404** | Nicht gefunden: Eine benötigte Ressource, zum Beispiel eine .exe-Datei, fehlt auf dem Server. |
| **408** | Zeitüberschreitung: Die Anfrage ist fehlgeschlagen, das Passwort kann trotzdem richtig gewesen sein. Ursache sind Instabilitäts-Strafen. |
| **451** | Nicht genug Charisma. |
| **453** | Das Limit für Stasis-Links ist erreicht. |
| **454** | In der Doku nicht erklärt (Name: „NoBlockRAM“, vermutlich kein blockierter RAM zum Freigeben). |
| **455** | Der Phishing-Angriff ist fehlgeschlagen. |
| **503** | Dienst nicht verfügbar: Der Server ist offline. |

Bei den Codes 403 und 454 nennt die Dokumentation nur den Namen; die Deutung bei 454 ist eine Vermutung.

# Begriffsverzeichnis

Die folgende Übersicht fasst die Begriffe des Glossars der offiziellen Dokumentation (Glossary of Terms) zusammen.

| Begriff | Bedeutung |
| --- | --- |
| **Dark Web** | Die vom TOR-Router bereitgestellte Infrastruktur. |
| **Darknet** | Das „dunkle“ Netzwerk im Dark Web. Der Zugang erfolgt über DarkscapeNavigator.exe. Alles, was in dieser Anleitung beschrieben wird, findet dort statt. |
| **„darkweb“** | Name eines Servers im Darknet. Er ist nicht mit dem Dark Web zu verwechseln. |
| **Mutation** | Einzelne Veränderung im Darknet. Server können ihre Position oder ihre Verbindungen zu anderen Servern ändern, neu starten oder offline gehen. |
| **Instability** | Name einer Strafe (Penalty), die auf die Authentifizierung wirkt: Sie dauert länger, und es steigt die Chance auf einen Timeout. Der Wert wächst mit der Zahl der Backdoors im Darknet. Backdoors auf stationären Servern und Stasis-Links zählen nicht mit. |
| **Authentifiziert** | Ein Skript ruft ns.dnet.authenticate mit dem richtigen Passwort auf. Dadurch erhält man Administratorrechte auf dem Server (wie beim Nuken) und das Skript bekommt eine Session mit dem Zielserver. |
| **Session** | Ein Skript braucht eine Session auf einem Darknet-Server, um ns.scp() oder ns.exec() auf diesen Server auszuführen. Man erhält sie durch ns.dnet.authenticate() mit dem richtigen Passwort. Alternativ geht ns.dnet.connectToSession() (synchron, geringer RAM-Bedarf), nachdem sich irgendein Skript auf diesem Server erfolgreich authentifiziert hat. Sessions gelten pro PID, also pro laufender Skriptinstanz: Jedes Skript braucht seine eigene Session. |
| **Verbunden (Connected)** | Jeder Server ist mit bestimmten anderen Servern verknüpft. Diese Verbindungen sieht man in der Oberfläche, mit dem Terminalbefehl scan oder über ns.dnet.probe(). Für die meisten dnet-Methoden ist eine solche direkte Verbindung erforderlich. ns.exec() benötigt eine direkte Verbindung, eine Backdoor oder einen Stasis-Link auf dem Zielserver. |
| **Offline** | Gelegentlich gehen Darknet-Server offline. Der Server wird dabei gelöscht, und alle Skripte auf ihm werden beendet. Später kann ein Server mit demselben Namen wieder online kommen, hat dann aber ein anderes Passwort und ist vollständig bereinigt. API-Aufrufe auf einen Offline-Server liefern eine Standard- bzw. Fehlerantwort statt der Exception, die man bei nicht existierenden Servern erhält. Wichtig: Die Liste der Offline-Server wird bei der Installation von Augmentationen und beim Neuladen des Spiels geleert. |

# Offizielle Überlegungen zum Skript-Design

Die offizielle Dokumentation nennt einige Überlegungen, die beim Entwurf von Darknet-Skripten helfen sollen. Sie sind als Fragen formuliert, die man sich vor dem Skripten stellen kann.

## Das Darknet verändert sich

Durch Mutationen werden Skripte manchmal beendet, und Server verschwinden. Daraus ergeben sich diese Fragen:

-   Wie bewahrt man Passwörter auf, damit sie nicht verloren gehen, wenn das Skript, das sie hält, beendet wird?
-   Wie erkennt man, dass ein benachbarter Server neu gestartet wurde?
-   Wie erholt man sich, wenn viele oder sogar alle laufenden Skripte beendet wurden?

## Das Netzwerk ist schwer zu durchqueren

Das Darknet ist ein verworrenes Netz, das sich aus der Ferne nicht ohne Weiteres durchqueren lässt.

-   Wie findet man einen Pfad zu einem Server, um sich im Terminal mit ihm zu verbinden?
-   Wie aktualisiert man seine Skripte, wenn es eine neue Version gibt?
-   Wie bringt man Skripte in Bereiche des Netzwerks, die nicht mit dem eigenen Standort verbunden sind?

## Viel RAM, aber schwer zugänglich

Im Darknet gibt es viel RAM, der Zugriff darauf ist jedoch schwieriger als im Standardnetzwerk.

-   Wie nutzt man diesen RAM am besten?
-   Wie koordiniert man die Skripte, die ihn nutzen, wenn sich die Lage ändert?

## Das Darknet als Datenquelle

Das Darknet ist eine Fundgrube für Daten, wenn man weiß, wo man suchen muss.

-   Manche Dateien auf Darknet-Servern enthalten Authentifizierungsinformationen.
-   Manchmal meldet sich ein Server bei einem anderen an. Die Zugangsdaten sind dann in den Server-Logs oder in aktiven Datenpaketen sichtbar.
-   In manchen Dateien findet man Listen mit häufig wiederverwendeten Passwörtern.

# Durch das Darknet navigieren mit ns.dnet.probe()

Darknet-Server versuchen, sich offiziellen Kontrollen zu entziehen, und erscheinen deshalb nicht bei ns.scan(). (Daher hat das „Darknet“ seinen Namen.) Um sie zu finden, braucht man zuerst DarkscapeNavigator.exe. Damit erhält man Zugriff auf die ns.dnet-API. Mit ns.dnet.probe() bekommt man dann eine Liste der Darknet-Server, die mit dem aktuellen Server verbunden sind.

Die Methode probe funktioniert nicht auf Distanz: Anders als ns.scan() kann sie keine weit entfernten Server erfassen. Um das Darknet zu erkunden, muss man daher seine Skripte Server für Server dorthin bringen.

Ein minimales Beispiel aus der offiziellen Dokumentation:

const nearbyDarknetServers = ns.dnet.probe();

for (const hostname of nearbyDarknetServers) {

  /\* do something with each server here \*/

}

Anstelle des Kommentars steht der Code, der mit jedem gefundenen Server etwas tut, zum Beispiel ein Passwort mit ns.dnet.authenticate() auszuprobieren.

# Serverzugriff erhalten

In Darknet-Server kann man nicht einfach mit ein paar gewöhnlichen Port-Openern eindringen. Stattdessen muss man die Passwörter mit Skripten knacken. Zum Glück geben die Serverlogs Hinweise und eine Rückmeldung zu jedem Versuch, das Passwort zu erraten. Es gibt verschiedene Modelle, die teilweise ähnliche Schwachstellen haben. Errät man das Passwort nicht, kann man oft noch Hinweise bei benachbarten Servern finden.

# Server knacken mit ns.dnet.authenticate() und ns.dnet.heartbleed()

Um mit einem Darknet-Server zu interagieren, braucht man sein Passwort. Zum Einstieg ruft man ns.dnet.getServerDetails() auf. Die Methode liefert wichtige Informationen über den Server: einen Hinweis zum Passwort und die Angabe, ob der Server noch online ist.

Mit await ns.dnet.authenticate() prüft man, ob ein geratenes Passwort stimmt. (Das await ist wichtig, denn Netzwerkanfragen brauchen Zeit.) Charisma ist keine Voraussetzung. Liegt es aber unter dem Wert, den der Server verlangt, dauert die Authentifizierung länger, und tief im Netz kann sie unmöglich werden. Mit mehr Charisma kommt man dagegen schneller an der Sicherheitskontrolle dieser anfälligen Server vorbei. Auch mehr Threads beschleunigen den Vorgang. Außerdem kann es schneller gehen, die Arbeit auf mehrere Skripte zu verteilen, sofern man sie koordinieren kann. Zu beachten ist, dass ns.dnet.authenticate() nur Server in der Nähe anvisieren kann, die direkt verbunden sind. Ob ein Server mit dem aktuellen verbunden ist, prüft man mit ns.dnet.probe() oder ns.dnet.getServerDetails().

Ein Beispiel aus der offiziellen Dokumentation:

const details = ns.dnet.getServerDetails(hostname);

if (!details.isConnectedToCurrentServer || !details.isOnline) {

  /\* If the server isn't connected or is offline, we can't authenticate \*/

  return false;

}

if (details.modelId === "ZeroLogon") {

  /\* Try to guess the password, based on the model ID and static password hint \*/

  ns.print(details.passwordHint);

}

Die erste Bedingung prüft, ob der Server mit dem aktuellen Server verbunden und online ist. Ist das nicht der Fall, bricht die Funktion mit return false ab, weil man sich nicht authentifizieren kann. Die zweite Bedingung ist ein Ansatzpunkt für das Passwort-Raten: Bei dem Modell ZeroLogon gibt das Skript den Passwort-Hinweis aus.

Beim Suchen nach dem Passwort kann man mit dem Exploit await ns.dnet.heartbleed() die Serverlogs auslesen. Die Methode holt die neuesten Logs des anvisierten Servers. In manchen Fällen enthalten sie zusätzliche Hinweise darauf, warum der letzte Passwortversuch falsch war. Neben den eigenen Authentifizierungsversuchen protokolliert der Server auch seinen eigenen Datenverkehr. Dieser ist oft nutzlos, enthält manchmal aber interessante Hinweise oder sogar Passwörter anderer Server. (Es sind dieselben Logs, die man in der Darknet-Oberfläche sieht, wenn man auf einen Server klickt.)

Führt man ns.dnet.authenticate() erfolgreich mit dem richtigen Passwort aus, erhält man Administratorrechte auf dem Server, ähnlich wie bei NUKE.EXE. Außerdem bekommen die Skripte eine Session mit diesem Server, sodass man ihn nun mit ns.scp() und ns.exec() bearbeiten kann.

Hat man das richtige Passwort herausgefunden, braucht man es später wieder, zum Beispiel damit andere Skripte sich verbinden können oder falls der Server neu startet und man die Skripte erneut starten muss. Deshalb sollte man das Passwort an einem dauerhaften Ort speichern, damit es nicht verloren geht, wenn das Skript später beendet wird.

Ein Beispiel aus der offiziellen Dokumentation:

const result = await ns.dnet.authenticate(hostname, passwordToAttempt);

if (result.success === false) {

  const recentLogResult = await ns.dnet.heartbleed(server, { peek: true });

  ns.print(recentLogResult.logs);

}

Schlägt der Authentifizierungsversuch fehl, liest das Beispiel mit ns.dnet.heartbleed() die aktuellen Logs des Servers aus und gibt sie mit ns.print() aus. So lässt sich erkennen, warum das Passwort nicht gestimmt hat.

# Server verändern mit ns.exec() und ns.scp()

Darknet-Server sind passwortgeschützt. Deshalb braucht man eine Session, um Administratorrechte zu erhalten, Dateien mit ns.scp() auf den Server zu kopieren oder Skripte mit ns.exec() dort auszuführen. Findet man das Passwort erfolgreich mit ns.dnet.authenticate(), bekommt das Skript, das den Befehl ausgeführt hat, automatisch eine Session.

Hat man sich mindestens einmal authentifiziert, können sich auch andere Skripte mit ns.dnet.connectToSession() und dem Passwort des Servers mit demselben Server verbinden. Das geschieht synchron und über jede Entfernung. Man muss also nicht auf einen authenticate-Aufruf warten.

Dateien lassen sich mit ns.scp() über jede Entfernung übertragen, sobald man eine Session aufgebaut hat. ns.exec() dagegen setzt voraus, dass der Zielserver direkt mit dem Server des Skripts verbunden ist oder eine Backdoor oder einen Stasis-Link besitzt. Direkte Verbindungen erkennt man mit ns.dnet.probe() oder ns.dnet.getServerDetails().

Ein Beispiel aus der offiziellen Dokumentation:

// the darknet server in "hostname" must be either backdoored, stasis linked, or directly connected to the server this

// script is running on to allow exec calls from the current server

if (ns.dnet.getServerDetails(hostname).isConnectedToCurrentServer) {

  ns.dnet.connectToSession(hostname, previouslyDiscoveredPassword);

  ns.scp("my\_script.js", hostname);

  ns.exec("my\_script.js", hostname, {

    preventDuplicates: true, // This prevents running multiple copies of this script, if there is already one on that server

  });

}

Das Beispiel prüft zuerst, ob der Server direkt mit dem aktuellen Server verbunden ist. Dann verbindet es sich per Session mit ihm, kopiert das Skript hinüber und startet es. Die Option preventDuplicates: true verhindert, dass das Skript mehrfach läuft, wenn auf dem Server bereits eine Kopie davon vorhanden ist.

# Server ausbeuten mit ns.dnet.openCache() und ns.dnet.phishingAttack()

Auf freigeschalteten Servern findet man manchmal wertvolle Daten in .cache-Dateien. Der Inhalt kann Geld, Erfahrung, Programme, Aktien oder Zugänge zum Aktienmarkt (WSE-Konto, TIX-API, 4S-Daten) sein, außerdem Datei- und Vertragsdateien oder sogar eine Augmentation. Das Öffnen kostet allerdings Karma. Man öffnet die Dateien im Terminal mit run oder per Skript auf dem jeweiligen Server mit ns.dnet.openCache(). Mit ns.ls(ns.getHostname(), '.cache') lässt sich prüfen, ob auf dem aktuellen Server überhaupt .cache-Dateien liegen.

Hat man Zugriff auf einen Darknet-Server, kann man ihn für eigene Zwecke nutzen. Eine Möglichkeit ist ns.dnet.phishingAttack(): Damit steigt das eigene Charisma, und man lockt wenig technikaffinen Führungskräften im mittleren Management Geld aus der Tasche. Oft misslingt der Versuch; die Erfolgschance steigt mit dem Charisma und der Erfolgsquote bei Verbrechen. Die Geldmenge wächst mit der Zahl der Threads. Gelegentlich fallen sogar versteckte .cache-Dateien ab. Die Methode läuft nur in Skripten auf Darknet-Servern.

# RAM freigeben mit ns.dnet.memoryReallocation()

Darknet-Server gehören bereits jemandem und werden meist schon genutzt. Bei manchen dieser Server ist nach der ersten Authentifizierung ein Teil des RAMs vom Besitzer belegt, für seine (offensichtlich verschwenderischen) Zwecke, und muss erst „befreit“ werden. Mit wiederholten Aufrufen von ns.dnet.memoryReallocation() gibt man den gesamten RAM für sich frei. Nachdem der RAM geräumt ist, findet man danach meist wertvolle .cache-Dateien. Die Menge des freigegebenen RAMs wächst mit Charisma und Threads. Die Methode wirkt nur auf einen authentifizierten, direkt verbundenen Server.

# Server stabilisieren mit ns.dnet.setStasisLink()

Server im Darknet sind bekanntermaßen unzuverlässig. Nach einer Mutation können sie neu starten oder offline gehen und dabei alle laufenden Skripte beenden. Außerdem können sie sich aus dem Bereich wegbewegen, in dem man gerade arbeitet. Dagegen steht eine begrenzte Anzahl von „Stasis-Links“ zur Verfügung. Man kann sie mit ns.dnet.setStasisLink() auf dem aktuellen Server setzen oder wieder entfernen. Ein Stasis-Link sperrt die Position des Servers im Darknet und verhindert, dass er offline geht. Außerdem kann man dann mit ns.exec() aus der Ferne Skripte auf ihm starten und sich vom Terminal aus mit ihm verbinden.

Die Server mit Stasis-Link zeigt ns.dnet.getStasisLinkedServers() an, das aktuelle Limit liefert ns.dnet.getStasisLinkLimit(). Zu beachten: ns.dnet.setStasisLink() braucht 12 GB RAM, und die Zahl der Stasis-Links ist begrenzt. Das Limit lässt sich durch besondere Augmentationen tief im Darknet erhöhen. Ein Stasis-Link hält nur den eigenen Server fest; andere Server können sich weiter bewegen oder offline gehen.

# Backdoors und ns.dnet.getDarknetInstability()

Installiert man Backdoors auf Darknet-Servern, kann man sich nicht nur über das Terminal mit dem Server verbinden, sondern auch mit ns.exec() aus beliebiger Entfernung Skripte auf ihm starten. Das ist ein großer Vorteil in einem Netzwerk, in dem nie sicher ist, ob gerade eine direkte Verbindung besteht.

Backdoors haben jedoch auch einen erheblichen Nachteil: Die „Instability“ (Instabilität) verändert das Verhalten der Authentifizierung und wächst mit der Zahl der vorhandenen Backdoors im Darknet. Konkret dauert die Authentifizierung länger, und sie läuft mit einer gewissen Wahrscheinlichkeit in einen Timeout. Backdoors auf stationären Servern zählen nicht mit. Die aktuellen Strafwerte der Instabilität liefert ns.dnet.getDarknetInstability().

# Server versetzen mit ns.dnet.induceServerMigration()

Manche Teile des Darknets sind von anderen getrennt und bilden sogenannte „Air Gaps“. Man kann sie nur überwinden, indem man bei einem Server „mitfährt“, während dieser sich bei einer Mutation bewegt. Auf einen passenden Zeitpunkt zu warten, ist unzuverlässig, lässt sich aber beschleunigen.

Ruft man ns.dnet.induceServerMigration() wiederholt auf, baut sich auf dem Zielserver eine Ladung auf, bis er sich schließlich bewegen muss. Oft wandert er dabei tiefer ins Netz, die Richtung ist aber nicht garantiert.

ns.dnet.induceServerMigration() kann nur Server anvisieren, die direkt mit dem aktuellen Server des Skripts verbunden sind. Zielen mehrere Server auf denselben Server, addiert sich der Effekt.

# Aktienvolatilität erhöhen mit ns.dnet.promoteStock()

Die Volatilität einer Aktie bestimmt, wie stark ihr Kurs bei jeder Aktualisierung des Aktienmarkts steigen oder fallen kann. Ruft man ns.dnet.promoteStock() wiederholt auf, kann man eine Aktie anvisieren und diese Volatilität stark erhöhen. Anders als die Aktienoptionen bei ns.hack() oder ns.grow() ändert das die Prognose (Forecast) nicht: Die Aktie bleibt auf ihrem grundsätzlichen Steig- oder Fallkurs. Gezielt eingesetzt bei wichtigen Aktien, die man besitzt, kaufen möchte oder auf die man Optionen hat, kann ns.dnet.promoteStock() den Gewinn am Aktienmarkt steigern. Zu beachten: Man braucht TIX-API-Zugang, und der Effekt lässt mit der Zeit nach, wenn man ihn nicht erneuert.

# Modelle und Lösungswege

Die Modelle lassen sich in vier Kategorien unterteilen. Jede Kategorie trainiert ein anderes Vorgehen: Informationen ablesen, bekannte Passwörter wiederverwenden, Daten umrechnen oder das Passwort über Rückmeldungen eingrenzen. Bei den Modellen steht jeweils, was man dabei lernt. Hinweis: Die offizielle Dokumentation hält die Modellliste bewusst unveröffentlicht; man soll die Modelle durch Ausprobieren entdecken. Die folgende Übersicht beruht daher auf Spielerfahrung und ist nicht vollständig.

## 1\. Die Lösung steht im Klartext

Die Lösung steht als Klartext neben dem Eingabefeld innerhalb der Liste der Eigenschaften.

-   ZeroLogon – Die Länge ist 0, es ist also kein Passwort gesetzt; man gibt nichts ein. **Lerninhalt:** Ein Server ohne Passwort ist ohne jede Hürde zugänglich. Fehlende Authentifizierung ist eine der einfachsten Sicherheitslücken.
-   DeskMemo\_3.1 – Das Passwort steht als Klartext im „Hint“-Feld. **Lerninhalt:** Wer Passwörter auf Notizzetteln oder in offen lesbaren Dateien ablegt, macht sie für jeden sichtbar.

## 2\. Passwort steht in einem Wörterbuch

Hier ist das Passwort nicht direkt sichtbar, sondern stammt aus einer begrenzten Liste gängiger Passwörter, die teils auch innerhalb von Servern versteckt sind. Das Prinzip entspricht einem Wörterbuchangriff (Dictionary Attack): Man probiert eine Liste wahrscheinlicher Kandidaten durch, statt blind zu raten. Deshalb sollte man gefundene Passwörter notieren oder speichern, um sie später wiederzuverwenden.

| Modell | Gefragt ist | Beispiele / Hinweise |
| --- | --- | --- |
| **FreshInstall\_1.0** | Gängige Default-Passwörter, die gelten, solange der Server nicht konfiguriert ist | „admin“, „password“, „0000“, „12345“ |
| **Laika4** | Hundenamen | Auf den Servern wurden nur 4 Kandidaten gefunden: „fido“, „spot“, „rover“, „max“ |
| **Eurozone Free** | Name eines Landes in ASCII; kann auch den vollen Namen verlangen | z. B. „Republic of Zypern“ |
| **TopPass** | Typische Passwörter | Alle Passwörter, die z. B. in OpenWebAccessPoint verwendet wurden, sowie Passwörter, die sich auf Servern befinden |

## 3\. Das Data-Feld muss bearbeitet werden

Das Passwort steht nicht im Klartext im „Hint“-Feld; stattdessen muss das Data-Feld bearbeitet werden. Meist reicht eine einfache Rechnung oder Umformung aus.

-   CloudBlare(tm) – Sonderzeichen müssen aus dem Data-Feld entfernt werden. Beispiel: 5>2\].\[0/1 ergibt 5201. **Lerninhalt:** Eingaben bereinigen (Sanitizing) und nur die relevanten Zeichen herausfiltern.
-   PHP 5.4 – Man muss ein Anagramm aus Zahlen bilden. Hint: „The Key is made from 557“. Wichtig: Die 557 selbst darf nicht ausgeschlossen werden! In diesem Fall war das Ergebnis 575. **Lerninhalt:** Systematisches Durchprobieren aller Kombinationen (Permutationen).
-   BellaCuore (einfache Server) – Man muss die römische Zahl in eine arabische Zahl umwandeln. **Lerninhalt:** Zahlen lassen sich in verschiedenen Darstellungen schreiben; man muss sie umrechnen können.
-   OctantVoxel – Man wandelt eine Zahl aus einem beliebigen Zahlensystem ins Dezimalsystem um. Hint: „the password is the base 9 number 211 in base 10“. Im Data-Feld steht die Basis des Zahlensystems (hier 9), danach die umzuwandelnde Zahl (hier 211). Rechnung: 211 zur Basis 9 wird zu 172, denn 1·9⁰ + 1·9¹ + 2·9² = 1 + 9 + 2·81 = 172. **Lerninhalt:** Stellenwertsysteme (Binär, Oktal, Hexadezimal usw.) und ihre Umrechnung.
-   Pr0verFl0 – Man muss ein beliebiges Zeichen 2·Length-mal wiederholen. Das Hint-Feld weist darauf hin, dass der Buffer 6 Bytes groß ist. Es wird ein Buffer Overflow simuliert: Die ersten 6 Zeichen werden mit den letzten 6 Zeichen verglichen, diese müssen gleich sein. **Lerninhalt:** Wird mehr Text eingegeben, als der reservierte Speicher (Buffer) fassen kann, läuft er in den angrenzenden Speicherbereich über und überschreibt dort Daten. Genau das nutzen Angreifer bei einem echten Buffer Overflow aus.

## 4\. Passwort raten und auf Rückmeldung reagieren

In manchen Fällen gibt man zunächst ein beliebiges Passwort ein und erhält daraufhin eine Rückmeldung, mit der man das Passwort schrittweise eingrenzt.

-   AccountsManager\_4.2 – Man muss erraten, welche Zahl gefragt ist. Nach jeder Eingabe erfährt man, ob die Zahl zu groß, zu klein oder genau richtig ist. Vorgehen: Man beginnt in der Mitte des möglichen Bereichs und wählt je nach Rückmeldung die Mitte der oberen oder unteren Hälfte als nächsten Versuch, bis man das Ergebnis erhält. **Lerninhalt:** Dieses Halbieren heißt binäre Suche und findet eine Zahl mit sehr wenigen Versuchen.
-   BellaCuore (tiefere Server) – Auch hier muss man eine Zahl erraten, allerdings als römische Zahl. Hint: „The password is between ’nulla’ and ’MCXVI’“, also zwischen 0 und 116. Man gibt eine beliebige römische Zahl ein und erhält die Antwort „PARUM BREVIS“ (lat. „nicht lang genug“, die Zahl ist zu klein) oder „ALTUS NIMIS“ (lat. „zu hoch“). **Lerninhalt:** Die binäre Suche funktioniert unabhängig von der Zahlendarstellung.
-   Factori-Os – Gesucht ist eine ganze Zahl. Man gibt eine beliebige Zahl ein und erfährt, ob das Passwort durch diese Zahl teilbar ist. Ziel ist es, das Passwort über seine Primfaktoren zu rekonstruieren. Die Schwierigkeit steigt mit der Länge: Bei 2 bis 3 Ziffern ist das Ergebnis schnell gefunden, bei 4 Ziffern oder mehr wird es aufwendig. Vorgehen: Man testet die Primzahlen der Reihe nach (2, 3, 5, 7, 11, …). Ist das Passwort teilbar, merkt man sich den Faktor und testet ihn erneut, um Mehrfachfaktoren zu erkennen. Das Produkt der gefundenen Faktoren ist das Passwort, sobald es so viele Stellen hat, wie das Length-Feld angibt. Hat es weniger Stellen, fehlt noch ein großer Primfaktor, den man durch Kombinieren des Produkts mit weiteren Primzahlen findet. Sonderfall: Ist eine 4-stellige Zahl durch keine Primzahl bis 97 teilbar, ist sie selbst eine Primzahl. Dann liefert die Rückmeldung erst bei der richtigen Zahl ein „teilbar“, und man muss die 4-stelligen Primzahlen nacheinander durchprobieren – hier lohnt sich ein Skript. **Lerninhalt:** Primfaktorzerlegung und der Unterschied zwischen zusammengesetzten Zahlen und Primzahlen. Primzahlen lassen sich nicht weiter zerlegen, und genau darauf beruhen Verschlüsselungsverfahren wie RSA.
-   PrimeTime 2 – Gesucht wird der größte Primfaktor einer bestimmten Zahl. Die Zahl ist sehr hoch, zum Beispiel 2605300031; von Hand ist die Primfaktorzerlegung daher kaum machbar, und ein Skript eignet sich deutlich besser. **Lerninhalt:** Manche Aufgaben sind für Menschen zu aufwendig, für Programme aber schnell zu lösen. Man lernt, solche Aufgaben zu automatisieren.
-   OpenWebAccessPoint – Man beobachtet die Logs und wartet, bis das Passwort darin erscheint. Gesucht wird eine Zeichenfolge, die sich in den Logs versteckt. Durch das Raten von Passwörtern provoziert man Reaktionen in den Logs, zum Beispiel: „Logging in with passcode: 1465357 …“ oder „9086463159753893326812343187653666666 u17ra\_501u7i0n5“. **Lerninhalt:** Logdateien verraten oft sensible Informationen. Daher dürfen Passwörter nie unverschlüsselt in Logs geschrieben werden.
-   RateMyPix.Auth – Ein Minispiel, bei dem man auf die Logs reagieren muss. Verlangt wird eine Zeichenfolge, meist aus Ziffern, deren Länge bekannt ist. Man gibt eine Zeichenfolge ein und erhält so viele 🌶-Zeichen, wie Zeichen richtig waren. Welche Zeichen richtig sind, verrät das Spiel nicht. **Lerninhalt:** Aus Rückmeldungen lässt sich ein Passwort Zeichen für Zeichen eingrenzen (Informationsleck).
-   NIL – Funktioniert ähnlich wie RateMyPix.Auth. Man gibt eine Zeichenfolge ein und erhält für jede Stelle die Rückmeldung, ob sie richtig ist. Beispiel: Die Eingabe 11111 liefert „yesn’t yesn’t yesn’t yes yesn’t“. Die vierte Ziffer ist also richtig. **Lerninhalt:** Wenn jede Stelle einzeln bewertet wird, lässt sich ein Passwort stellenweise knacken.
-   DeepGreen – Ähnlich wie NIL und RateMyPix.Auth. Man muss eine Zeichenfolge bekannter Länge eingeben. Die Rückmeldung verrät, wie viele Zeichen richtig sind und wie viele davon an der richtigen Stelle stehen. Beispiel: Die Rückmeldung „0,1“ bedeutet, dass zwar eine Ziffer richtig ist, aber an der falschen Stelle steht. **Lerninhalt:** Logisches Kombinieren: Aus jeder Rückmeldung schließt man Möglichkeiten aus.
-   KingOfTheHill – Ziel ist es, eine Höhe von mehr als 10.000 m zu erreichen. Gibt man eine Zahl ein, erhält man als Rückmeldung, wie nah man an den 10.000 m ist. Beispiel: Bei 10 lautet die Nachricht „current altitude: 0.00000 m; highest peak: 10,000 m“ und „data: 0“. Bei 50 folgt „data: 7.020667798504735e-247“, die Zahl ist also noch zu niedrig. Bei 99 erhält man „current altitude: 7788.00783 m; highest peak: 10,000 m“ und „data: 7788.007830714048“. Man ist nah dran. Mit 98 ist die Antwort schließlich richtig. **Lerninhalt:** Man tastet sich an einen Optimalwert heran, indem man die Rückmeldung als Orientierung nutzt.

# Übersicht der Modelle

Die folgende Tabelle fasst alle beschriebenen Modelle zusammen.

| Modell | Kategorie | Lösungsweg |
| --- | --- | --- |
| **ZeroLogon** | 1 – Klartext | Kein Passwort (Länge 0) |
| **DeskMemo\_3.1** | 1 – Klartext | Passwort steht im „Hint“-Feld |
| **FreshInstall\_1.0, Laika4, Eurozone Free, TopPass** | 2 – Wörterbuch | Kandidatenliste durchprobieren |
| **CloudBlare(tm)** | 3 – Data-Feld | Sonderzeichen entfernen |
| **PHP 5.4** | 3 – Data-Feld | Anagramm bilden |
| **BellaCuore (einfach)** | 3 – Data-Feld | Römische in arabische Zahl umwandeln |
| **OctantVoxel** | 3 – Data-Feld | Zahlensystem umrechnen |
| **Pr0verFl0** | 3 – Data-Feld | Zeichen 2·Length-mal wiederholen (Buffer Overflow) |
| **AccountsManager\_4.2** | 4 – Rückmeldung | Binäre Suche |
| **BellaCuore (tief)** | 4 – Rückmeldung | Binäre Suche mit römischen Zahlen |
| **Factori-Os, PrimeTime 2** | 4 – Rückmeldung | Primfaktorzerlegung (oft per Skript) |
| **OpenWebAccessPoint** | 4 – Rückmeldung | Logs beobachten |
| **RateMyPix.Auth, NIL, DeepGreen** | 4 – Rückmeldung | Zeichenweise eingrenzen |
| **KingOfTheHill** | 4 – Rückmeldung | Höhe mit Rückmeldung annähern |

# Mensch gegen Computer: Lösungsstrategien

Viele Aufgaben lassen sich auf zwei Arten lösen: Ein Mensch denkt mit, erkennt Muster und wählt gezielt Versuche. Ein Computer ist dagegen schnell und ausdauernd, probiert sehr viele Möglichkeiten durch und rechnet fehlerfrei. Die folgende Tabelle zeigt für jedes Modell beide Wege.

| Modell | Wie ein Mensch es löst | Wie ein Computer es löst |
| --- | --- | --- |
| **ZeroLogon** | Leeres Passwort-Feld bestätigen. | Leeren String senden. |
| **DeskMemo\_3.1** | Passwort aus dem „Hint“-Feld ablesen und eintippen. | Hint auslesen und direkt als Passwort verwenden. |
| **FreshInstall\_1.0** | Gängige Standardpasswörter der Reihe nach ausprobieren. | Kurze Liste (admin, password, 0000, 12345 …) in einer Schleife durchlaufen, bis die Antwort „richtig“ lautet. |
| **Laika4** | Die vier gefundenen Hundenamen nacheinander eingeben. | Die gesammelten Kandidaten in einer Schleife testen. |
| **Eurozone Free** | Ländernamen der Eurozone durchprobieren, auch in der Langform. | Liste der Länder samt Langformen speichern und durchprobieren, eventuell passend zur Length vorfiltern. |
| **TopPass** | Gesammelte Passwörter und Servertexte erneut eintippen. | Alle bisher gefundenen Passwörter in einer Datei sammeln und nach Länge filtern; nur passende Kandidaten testen. |
| **CloudBlare(tm)** | Sonderzeichen im Data-Feld streichen, übrig bleiben die Ziffern. | Alle Zeichen entfernen, die keine Ziffern sind (z. B. per regulärem Ausdruck). |
| **PHP 5.4** | Ziffern umsortieren, bis das Passwort passt; die Ausgangszahl selbst mitprobieren. | Alle Permutationen der Ziffern erzeugen und der Reihe nach testen. |
| **BellaCuore (einfach)** | Römische Zahl von Hand in eine arabische umrechnen. | Zeichen in Werte übersetzen (I=1, V=5, X=10, L=50, C=100 …); steht ein kleinerer Wert vor einem größeren, wird er abgezogen, sonst addiert. |
| **OctantVoxel** | Ziffern mit der Stellenwert-Rechnung umrechnen (z. B. 2·81 + 1·9 + 1 = 172). | Zahl in der angegebenen Basis in eine Dezimalzahl umrechnen (Standardfunktion der Programmiersprache). |
| **Pr0verFl0** | Ein Zeichen insgesamt 2·Length-mal eintippen. | Zeichen mit der Länge 2·Length erzeugen und senden. |
| **AccountsManager\_4.2 / BellaCuore (tief)** | Immer die Mitte des Bereichs raten und anhand von „zu groß/zu klein“ halbieren. | Binäre Suche: untere und obere Grenze führen, Mitte testen, Grenze anpassen. Bei BellaCuore Zahlen vorher in römische Schreibweise umwandeln. |
| **Factori-Os** | Primzahlen der Reihe nach testen, Faktoren notieren und multiplizieren. | Alle Primzahlen bis zu einer Grenze testen, Faktoren mehrfach prüfen und multiplizieren; bei 4 Ziffern alle Primzahlen durchprobieren. |
| **PrimeTime 2** | Praktisch nicht von Hand lösbar. | Zahl durch kleinste Teiler dividieren, bis nur noch der größte Primfaktor übrig bleibt (Probedivision). |
| **OpenWebAccessPoint** | Logs lesen und die auffällige Zeichenfolge als Passwort verwenden. | Log-Ausgaben automatisch auslesen und das Passwort mit einem Muster herausfiltern. |
| **RateMyPix.Auth / NIL / DeepGreen** | Stelle für Stelle raten und aus den Rückmeldungen auf Ziffern schließen. | Je Stelle alle Ziffern durchprobieren, Rückmeldung auswerten und Treffer festhalten. DeepGreen zusätzlich: Positionen als Kandidatenliste führen und ausschließen. |
| **KingOfTheHill** | Zahlen ausprobieren und sich an 10.000 m herantasten. | Kandidaten systematisch durchlaufen und nach der höchsten Rückmeldung (Höhe) suchen, bis die Antwort „richtig“ lautet. |

**Fazit:** Bei Klartext-, Wörterbuch- und einfachen Rechenaufgaben ist der Mensch meist schneller. Sobald viele Kombinationen, große Zahlen oder wiederholte Versuche nötig sind (Permutationen, Primfaktoren, Ziffernraten), lohnt sich ein Skript. Die Kunst besteht darin, zu erkennen, welcher Weg zur Aufgabe passt.

# Das Labyrinth am Ende des Darkwebs

Ist der Spieler am unteren Ende des Darkwebs angekommen, muss er zunächst manuell ein Labyrinth durchsuchen, bis er ein Kreuz findet. Dazu gibt er in das Textfeld einen der Befehle go north, go west, go south oder go east ein. Nach jedem Schritt erhält er Koordinaten. Das Labyrinth lässt sich daher als zweidimensionales Array (Raster) auffassen.

## Wie ein Mensch das Labyrinth löst

-   Die Koordinaten auf Papier oder in einer Tabelle als Karte eintragen.
-   Sackgassen und Wände markieren, damit man nicht mehrmals dieselbe Stelle prüft.
-   Systematisch vorgehen, zum Beispiel immer an einer Wand entlang (Wandfolger-Methode) oder zuerst eine Richtung bis zum Ende verfolgen.
-   Nach jeder Sackgasse zur letzten Abzweigung zurückgehen und eine andere Richtung wählen.

## Wie ein Computer das Labyrinth löst

-   **Karte speichern:** Jede besuchte Koordinate wird in einem 2D-Array oder einer Liste gespeichert, ebenso, in welche Richtungen es nicht weiterging.
-   **Tiefensuche (Backtracking):** Das Programm geht in eine freie, noch nicht besuchte Richtung. Gibt es keine mehr, geht es zur letzten Abzweigung zurück. So wird jedes Feld höchstens einmal betreten.
-   **Rückweg merken:** Die gelaufenen Schritte werden gespeichert (Stapel), damit der Rückweg bekannt ist, ohne ihn neu zu suchen.
-   **Kürzester Weg:** Ist die Karte bekannt, kann eine Breitensuche den kürzesten Weg zum Kreuz berechnen, falls man später erneut dorthin muss.

## Welche Informationen erhält eine KI?

Laut Beobachtung im Spiel erhält man nach jedem Schritt Koordinaten. Vermutlich reicht das, um sich eine eigene Karte aufzubauen: Das Programm vergleicht die neue Position mit der alten und erkennt daran, ob der Schritt gelungen ist oder an einer Wand endete. **Hinweis:** Welche Daten ein Skript genau zurückbekommt (zum Beispiel, ob Wände angezeigt werden oder nur die Position), ist hier noch nicht gesichert und sollte im Spiel geprüft werden.

## Lerninhalt

Das Labyrinth trainiert, ein Problem in Zustände (Position) und Aktionen (vier Richtungen) zu zerlegen. Mit einer Karte lassen sich Sackgassen vermeiden. Dies ist die Grundlage von Such- und Navigationsalgorithmen.

# RAM-Budget auf Darknet-Servern

Verschiedene Funktionen verbrauchen unterschiedlich viel RAM auf den Servern. Deshalb ist es wichtig, sparsam mit den teureren Funktionen umzugehen. Die durchschnittliche Größe eines Darknet-Servers liegt bei 16 GB RAM, deshalb dürfen Skripte nicht zu groß sein. Es müssen also mehrere Skripte verwendet werden, die zu unterschiedlichen Zeitpunkten und unter bestimmten Bedingungen laufen.

Das Beispielskript aus der Dokumentation verbraucht 4,2 GB, dabei werden nicht alle Funktionen verwendet. Hier steht eine gekürzte und vereinfachte Fassung; das vollständige Skript steht im Anhang.

export async function main(ns) {

  while (true) {

    // Nachbarserver finden

    const nearbyServers = ns.dnet.probe();

    for (const hostname of nearbyServers) {

      // Passwort knacken

      const ok = await serverSolver(ns, hostname);

      if (!ok) continue;

      // Skript kopieren und starten

      ns.scp(ns.getScriptName(), hostname);

      ns.exec(ns.getScriptName(), hostname, { preventDuplicates: true });

    }

    await ns.sleep(5000);

  }

}

export const serverSolver = async (ns, hostname) => {

  const details = ns.dnet.getServerDetails(hostname);

  if (!details.isConnectedToCurrentServer || !details.isOnline) return false;

  if (details.hasSession) return true;

  switch (details.modelId) {

    case "ZeroLogon":

      return (await ns.dnet.authenticate(hostname, "")).success;

    // weitere Modelle folgen hier

    default:

      return false;

  }

};

Die folgende Tabelle schlüsselt den Verbrauch des Beispielskripts auf. Die Werte stammen aus der Datei NetscriptDefinitions.d.ts. Jede Funktion wird nur einmal gezählt, auch wenn das Skript sie mehrfach aufruft.

| Funktion | RAM (GB) | Im Skript | Zweck |
| --- | --- | --- | --- |
| **Grundkosten (baseCost)** | 1,60 | 1× | Fallen für jedes Skript an, unabhängig von den Funktionen |
| **ns.exec()** | 1,30 | 1× | Skript auf dem Zielserver starten |
| **ns.scp()** | 0,60 | 1× | Skript auf den Zielserver kopieren |
| **ns.dnet.authenticate()** | 0,40 | 1× | Passwort ausprobieren |
| **ns.dnet.probe()** | 0,20 | 1× | Verbundene Darknet-Server finden |
| **ns.dnet.getServerDetails()** | 0,10 | 1× | Modell, Hinweis und Verbindungsstatus abfragen |
| **ns.getScriptName(), ns.sleep(), ns.tprint()** | 0,00 | – | Kostenlos |
| **Summe** | **4,20** | – | Rest auf einem 16-GB-Server: 11,80 GB |

Weitere Funktionen, die für ein vollständiges Skript wichtig sind, kosten so viel RAM (Quelle: NetscriptDefinitions.d.ts). Besonders teuer ist ns.dnet.setStasisLink(), das allein fast dreimal so viel RAM braucht wie das gesamte Beispielskript. Gleiche Funktionen im selben Skript zählen nur einmal.

| Funktion | RAM (GB) | Zweck |
| --- | --- | --- |
| **ns.dnet.setStasisLink()** | 12,00 | Stasis-Link setzen oder entfernen |
| **ns.dnet.induceServerMigration()** | 4,00 | Server zum Umzug zwingen |
| **ns.dnet.openCache()** | 2,00 | .cache-Datei öffnen |
| **ns.dnet.phishingAttack()** | 2,00 | Geld per Phishing erbeuten |
| **ns.dnet.promoteStock()** | 2,00 | Volatilität einer Aktie erhöhen |
| **ns.dnet.memoryReallocation()** | 1,00 | Blockierten RAM freigeben |
| **ns.dnet.heartbleed()** | 0,60 | Logs des Zielservers auslesen |
| **ns.dnet.connectToSession()** | 0,05 | Session mit bekanntem Passwort aufbauen |
| **ns.dnet.getBlockedRam(), getStasisLinkLimit(), getDarknetInstability(), nextMutation()** | 0,00 | Kostenlose Abfragen |
| **ns.run()** | 1,00 | Skript auf dem eigenen Server starten |
| **ns.kill()** | 0,50 | Skript beenden |
| **ns.ls()** | 0,20 | Dateien auflisten |
| **ns.getScriptRam()** | 0,10 | RAM-Bedarf eines Skripts prüfen |
| **ns.getServerMaxRam(), ns.getServerUsedRam()** | 0,05 | RAM eines Servers abfragen |
| **ns.read(), ns.write()** | 0,00 | Dateien lesen und schreiben (zum Speichern von Passwörtern) |

# Aktueller Stand

Dieses Kapitel hält den Stand des eigenen Skripts fest. Es wird laufend ergänzt.

## Das eigene Skript

Der Darknet-Crawler arbeitet nicht mehr nur beobachtend. Jede Instanz untersucht die direkt verbundenen Server, hält Hostbeobachtungen fest und versucht bekannte Sessions wiederherzustellen. Auf einem direkt verbundenen Server startet sie höchstens einen Solver und verbreitet höchstens einen weiteren Crawler pro Zyklus. Bereits laufende Crawler werden nicht doppelt gestartet.

Automatisch gestartet werden alle registrierten Solver-Worker, deren Solver kein Heartbleed verwendet. Ausgenommen sind AccountManager, BigMood, DeepGreen, Factori-Os, KingOfTheHill, NIL, OpenWebAccessPoint, RateMyPix.Auth und Roman/BellaCuore. Für nicht registrierte oder nicht eindeutig unterstützte Modell-IDs protokolliert der Crawler den Grund. Automatisches Looting und Labyrinth-Lösen bleiben deaktiviert. Stasis wird nicht automatisch gesetzt; manuell ist es nur für einen Server vorgesehen, dessen Modell-ID „Labyrinth“ enthält.

Solange das Labyrinth in der aktuellen Mutation noch nicht frisch beobachtet wurde, erkunden die Crawler weiter und starten zulässige Solver. Sobald ein Labyrinth-Host erkannt wird, meldet der Home-Crawler Host, Tiefe und Charisma-Anforderung. Allgemeine Solver- und Crawler-Verbreitung pausieren; Crawler auf nicht mehr benötigten Servern beenden sich. Home, der Darkweb-Host und Beobachter direkt neben dem Labyrinth bleiben aktiv. Damit kann eine spätere Mutation die Zielbeobachtung ungültig machen und die Erkundung wieder aufnehmen.

Wenn das Charisma noch unter der Anforderung liegt, startet der Crawler auf `darkweb` den DNet-Phishing-Farmer. Dieser ruft `ns.dnet.phishingAttack()` wiederholt auf, bis das Ziel erreicht ist; der normale UNI- oder Leadership-Trainingspfad wird nicht verändert. Nach dem Erreichen des Ziels bleibt der Farmer inaktiv. Ein fehlgeschlagener Solver- oder Phisher-Start meldet den verfügbaren und benötigten RAM und wird höchstens einmal pro Minute erneut versucht.

Die Verbreitung ist pro Zyklus begrenzt, vor dem Labyrinth-Fund aber nicht global auf eine feste Zahl von Servern gedeckelt. Bei Leerlauf steigt das Polling-Intervall schrittweise von 10 auf höchstens 60 Sekunden. Netscript-Ports sind hostübergreifend gemeinsam; daher lesen Sys-Logger, DNet-Master und Performance-Monitor ihre Meldungen direkt von den jeweiligen Ports.

## Bekanntes Problem: Performance

Die neue Implementierung ist noch nicht im Spiel unter Last vermessen. Vor dem Labyrinth-Fund kann die Gesamtzahl aktiver Crawler weiterhin mit der Zahl erreichter Server wachsen. Nach dem Fund werden nicht mehr benötigte Instanzen beendet. Daher ist noch offen, ob die Performance-Probleme damit vollständig behoben sind.

## Nächste Schritte

-   Im Spiel RAM-Verbrauch, Zahl aktiver Crawler und Zykluszeiten beobachten.
-   Prüfen, ob ein globales Limit für gleichzeitig laufende Crawler nötig ist.
-   Die Performance nach einer längeren Laufzeit erneut bewerten.

# Anhang: Vollständiges Beispielskript

Hier steht das vollständige Beispielskript aus der Dokumentation. Es verbraucht 4,2 GB RAM. Die Aufschlüsselung steht im Kapitel „RAM-Budget auf Darknet-Servern“.

/\*\* @param {NS} ns \*/

export async function main(ns) {

  while (true) {

    // Get a list of all darknet hostnames directly connected to the current server

    const nearbyServers = ns.dnet.probe();

    // Attempt to authenticate with each of the nearby servers, and spread this script to them

    for (const hostname of nearbyServers) {

      const authenticationSuccessful = await serverSolver(ns, hostname);

      if (!authenticationSuccessful) {

        continue; // If we failed to auth, just move on to the next server

      }

      // If we have successfully authenticated, we can now copy and run this script on the target server

      ns.scp(ns.getScriptName(), hostname);

      ns.exec(ns.getScriptName(), hostname, {

        preventDuplicates: true, // This prevents running multiple copies of this script

      });

    }

    // TODO: free up blocked RAM on this server using ns.dnet.memoryReallocation(hostname)

    // TODO: look for .cache files on this server and open them with ns.dnet.openCache(filename)

    // TODO: take advantage of the extra RAM on darknet servers to run ns.dnet.phishingAttack() calls for money

    await ns.sleep(5000);

  }

}

/\*\* Attempts to authenticate with the specified server using the Darknet API.

 \* @param {NS} ns

 \* @param {string} hostname - the name of the server to attempt to authorize on

 \*/

export const serverSolver = async (ns, hostname) => {

  // Get key info about the server, so we know what kind it is and how to authenticate with it

  const details = ns.dnet.getServerDetails(hostname);

  if (!details.isConnectedToCurrentServer || !details.isOnline) {

    // If the server isn't connected or is offline, we can't authenticate

    return false;

  }

  // If you are already authenticated to that server with this script, you don't need to do it again

  if (details.hasSession) {

    return true;

  }

  switch (details.modelId) {

    case "ZeroLogon":

      return authenticateWithNoPassword(ns, hostname);

    // TODO: handle other models of darknet servers here

    // TODO: get recent server logs with \`await ns.dnet.heartbleed(hostname)\` for more detailed logging on

    // failed auth attempts

    default:

      ns.tprint(\`Unrecognized modelId: ${details.modelId}\`);

      return false;

  }

};

/\*\* Authenticates on 'ZeroLogon' type servers, which always have an empty password.

 \* @param {NS} ns

 \* @param {string} hostname - the name of the server to attempt to authorize on

 \*/

const authenticateWithNoPassword = async (ns, hostname) => {

  const result = await ns.dnet.authenticate(hostname, "");

  // TODO: store discovered passwords somewhere safe, in case we need them later

  return result.success;

};

/\*\* This lets you tab-complete putting "--tail" on the run command so you can see the script logs as it runs, if you want

 \* If you add support to the script to take other arguments, you can add them here as well for convenience

 \* @param {AutocompleteData} data \*/

export function autocomplete(data) {

  return \["--tail"\];

}