// Gegevens van het bedrijf. Pas deze waarden aan; ze verschijnen in de app en in de privacyverklaring.
export const CONFIG = {
  bedrijf: 'Togahuis',            // naam zoals klanten die kennen
  email: '',                      // contactadres voor vragen en verwijderverzoeken, bijv. 'info@togahuis.nl'
  telefoon: '',                   // optioneel, bijv. WhatsApp-nummer waar klanten de bestanden naartoe sturen
  bewaartermijn: '30 dagen na levering van je toga',  // wanneer foto's uiterlijk verwijderd worden
  verplicht: ['front', 'back', 'side'],  // foto's die de klant niet mag overslaan ('diag' = schuin voor)
  minimumLeeftijd: 16,            // jonger: toestemming van een ouder nodig
  versie: '1.0.0'
};
