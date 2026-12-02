# UK Energy Price Cap (Ofgem)

Zeigt in Gladys den Energiepreisdeckel von Ofgem für Ihre Region: Arbeitspreise pro kWh und tägliche Grundgebühren für Strom und Gas im aktuellen Quartal. Er gilt für Standard-Variabel-Tarife in Großbritannien (England, Schottland und Wales).

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **UK Energy Price Cap (Ofgem)** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und wählen Sie:

- **Region**: Ihre Ofgem-Tarifregion (steht auf Ihrer Rechnung) oder den GB-Durchschnitt.
- **Zahlungsart**: Lastschrift / andere, Standard-Kredit oder Prepaid-Zähler.
- **Stromzähler**: Einzeltarif oder Mehrtarif (zum Beispiel Economy 7).

Es sind weder ein Konto noch ein API-Schlüssel nötig. Speichern Sie und testen Sie die Verbindung mit **Ofgem-Daten prüfen**. Eine geänderte Konfiguration ändert die veröffentlichten Werte, nicht das Gerät.

## Verwendung

Öffnen Sie den Tab **Entdeckung** und fügen Sie das Gerät **Ofgem price cap** hinzu. Es hat sechs schreibgeschützte Sensoren in Pfund (£): Arbeitspreis für Strom und Gas (£/kWh), Grundgebühr (£/Tag) und typische Jahresrechnung (£). Die Werte enthalten die Mehrwertsteuer und werden im Verlauf gespeichert.

Ofgem veröffentlicht den Deckel einmal pro Quartal als Tabelle. Die Integration lädt sie höchstens alle sechs Stunden herunter.

Die Preise werden aus den Ofgem-Werten berechnet (Deckel bei Nullverbrauch für die Grundgebühr, Deckel beim typischen Verbrauch für den Arbeitspreis, mit 2.500 kWh Strom bei Einzeltarif, 3.400 kWh bei Mehrtarif und 9.500 kWh Gas). Sie können leicht von den nationalen Schlagzeilenwerten von Ofgem abweichen.

## Szenen und Dashboards

- **Auslöser „Preisdeckel geändert“**: wird ausgelöst, wenn der Ofgem-Deckel für einen neuen Quartalszeitraum gilt. Filter nach Zahlungsart. Variablen: `period`, `period_start`, `region`, `electricity_unit_rate`, `electricity_standing_charge`, `gas_unit_rate`, `gas_standing_charge`.
- **Aktion „Preisdeckel aktualisieren“**: liest die Ofgem-Daten sofort und gibt Zeitraum, Region und die vier Preise zurück, nutzbar für die nächsten Aktionen der Szene.
- **Widget „Energiepreisdeckel“**: Arbeitspreise und Grundgebühren für Strom und Gas, Deckelzeitraum, Region und Zahlungsart sowie eine Schaltfläche zum Aktualisieren.

## Fehlerbehebung

- _Ofgem-Daten nicht verfügbar_: Die Ofgem-Website oder die Datei konnte nicht gelesen werden. Die Integration versucht es selbst erneut und behält die letzten Werte.
- Nach dem Hinzufügen des Geräts erscheint nichts: Warten Sie eine Minute auf die erste Abfrage oder nutzen Sie **Ofgem-Daten prüfen**.
