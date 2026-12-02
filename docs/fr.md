# UK Energy Price Cap (Ofgem)

Affiche dans Gladys le plafond de prix de l'énergie d'Ofgem pour votre région : tarifs du kWh et abonnements journaliers d'électricité et de gaz, pour la période trimestrielle en cours. Il concerne les tarifs standard variables en Grande-Bretagne (Angleterre, Écosse et pays de Galles).

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **UK Energy Price Cap (Ofgem)** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et choisissez :

- **Région** : votre région tarifaire Ofgem (indiquée sur votre facture), ou la moyenne GB.
- **Mode de paiement** : prélèvement / autre, paiement à réception de facture, ou compteur à prépaiement.
- **Compteur d'électricité** : tarif unique, ou multi-tarif (par exemple Economy 7).

Aucun compte ni clé d'API n'est nécessaire. Enregistrez, puis utilisez **Vérifier les données Ofgem** pour tester la connexion. Changer la configuration change les valeurs publiées, pas l'appareil.

## Utilisation

Ouvrez l'onglet **Découverte** et ajoutez l'appareil **Ofgem price cap**. Il a six capteurs en lecture seule, en livres (£) : tarif du kWh d'électricité et de gaz (£/kWh), abonnement (£/jour) et facture annuelle type (£). Les valeurs incluent la TVA et sont conservées dans l'historique.

Ofgem publie le plafond dans un tableur, une fois par trimestre. L'intégration le télécharge au plus toutes les six heures.

Les tarifs sont calculés à partir des niveaux d'Ofgem (plafond à consommation nulle pour l'abonnement, plafond à consommation type pour le prix du kWh, avec 2 500 kWh d'électricité en tarif unique, 3 400 kWh en multi-tarif et 9 500 kWh de gaz). Ils peuvent différer légèrement des chiffres nationaux annoncés par Ofgem.

## Scènes et tableaux de bord

- **Déclencheur « Plafond de prix modifié »** : se déclenche quand le plafond Ofgem passe à une nouvelle période trimestrielle. Filtre par mode de paiement. Variables : `period`, `period_start`, `region`, `electricity_unit_rate`, `electricity_standing_charge`, `gas_unit_rate`, `gas_standing_charge`.
- **Action « Actualiser le plafond de prix »** : lit les données Ofgem maintenant et renvoie la période, la région et les quatre tarifs, utilisables par les actions suivantes de la scène.
- **Widget « Plafond des prix de l'énergie »** : tarifs et abonnements d'électricité et de gaz, période du plafond, région et mode de paiement, avec un bouton d'actualisation.

## Dépannage

- _Données Ofgem indisponibles_ : le site d'Ofgem ou le fichier n'a pas pu être lu. L'intégration réessaie seule et garde les dernières valeurs.
- Rien ne s'affiche après l'ajout de l'appareil : attendez une minute le premier relevé, ou utilisez **Vérifier les données Ofgem**.
