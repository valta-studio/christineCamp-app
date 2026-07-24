export const locales = ['en', 'de', 'cs'] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  en: 'English',
  de: 'Deutsch',
  cs: 'Čeština',
};

export function localePath(locale: Locale) {
  return locale === 'en' ? '/' : `/${locale}/`;
}

const en = {
  meta: {
    title: 'CampReg — Guest operations for campsites',
    description:
      'Bookings, pre-arrival check-in, guest registers, deadlines, tourist tax and reporting for campsites in Austria and the Czech Republic.',
  },
  nav: {
    product: 'Product',
    workflow: 'Workflow',
    countries: 'Countries',
    trust: 'Trust',
    signIn: 'Sign in',
    register: 'Register your campsite',
    menu: 'Open navigation',
    language: 'Change language',
  },
  hero: {
    eyebrow: 'Guest operations, built for campsites',
    title: 'Every guest stay, under control.',
    body: 'CampReg brings bookings, pre-arrival check-in, guest registers, deadlines, tourist tax and reports into one calm workspace.',
    primary: 'Register your campsite',
    secondary: 'See how it works',
    proof: ['Austria & Czech Republic', 'No document photos stored', 'English · Deutsch · Čeština'],
    imageAlt: 'CampReg bookings dashboard with fictional campsite reservations',
  },
  outcomes: [
    { value: 'One', label: 'shared workspace from booking to checkout' },
    { value: 'Clear', label: 'deadlines and tasks for the whole team' },
    { value: 'Calm', label: 'reception work, even on busy arrival days' },
  ],
  product: {
    eyebrow: 'The working day, connected',
    title: 'Everything your team needs to welcome guests well.',
    body: 'Replace scattered forms, spreadsheets and last-minute checks with one reliable flow.',
    features: [
      {
        number: '01',
        title: 'Bookings & pre-arrival',
        body: 'Create stays, send personal self-check-in links and see who has completed their details before arrival.',
        accent: 'Bookings ready before the queue starts.',
      },
      {
        number: '02',
        title: 'Fast reception check-in',
        body: 'Read MRZ data, confirm required fields and collect Austrian guest signatures in a focused reception flow.',
        accent: 'Less typing. More attention for the guest.',
      },
      {
        number: '03',
        title: 'Registers & deadlines',
        body: 'Keep statutory guest records searchable and surface due, overdue and completed compliance work.',
        accent: 'The next action is always visible.',
      },
      {
        number: '04',
        title: 'Tourist tax & statistics',
        body: 'Maintain effective tax rates, review monthly totals and understand occupancy and nationality trends.',
        accent: 'Numbers that reconcile with your register.',
      },
      {
        number: '05',
        title: 'Teams with clear roles',
        body: 'Give owners, managers and reception staff the access they need without sharing a single account.',
        accent: 'A workspace that matches your team.',
      },
      {
        number: '06',
        title: 'Exports & booking API',
        body: 'Download register data and connect external booking sources through tenant-scoped API keys.',
        accent: 'Your data stays useful and portable.',
      },
    ],
  },
  workflow: {
    eyebrow: 'A simpler arrival',
    title: 'From reservation to registered guest in three clear steps.',
    imageAlt: 'CampReg guest register with fictional guest records and registration statuses',
    steps: [
      {
        number: '1',
        title: 'Create or receive the booking',
        body: 'Add the stay in CampReg or send it through the booking API.',
      },
      {
        number: '2',
        title: 'Let guests prepare',
        body: 'A personal link collects details before arrival, on the guest’s own phone.',
      },
      {
        number: '3',
        title: 'Review and welcome',
        body: 'Reception confirms the record, handles exceptions and keeps every deadline visible.',
      },
    ],
  },
  countries: {
    eyebrow: 'Local requirements, one product',
    title: 'Purpose-built for Austria and the Czech Republic.',
    body: 'Country-aware fields and workflows help your team collect the right information without turning receptionists into compliance experts.',
    at: {
      name: 'Austria',
      label: 'AT',
      title: 'Gästeverzeichnis without the paper chase.',
      points: ['Guest signatures', '24-hour entry status', 'Long-stay Meldezettel flags', 'Tourist-tax statements'],
    },
    cz: {
      name: 'Czech Republic',
      label: 'CZ',
      title: 'A clearer path through guest reporting.',
      points: ['Foreign-guest records', 'Working-day deadline tracking', 'Register and CSV exports', 'Tourist-tax statements'],
    },
    note: 'CampReg supports operational compliance workflows. It does not replace advice from your municipality or legal counsel.',
  },
  trust: {
    eyebrow: 'Privacy by design',
    title: 'Keep guest data protected and accountable.',
    body: 'CampReg is designed for sensitive registration data, with practical safeguards built into the product and its infrastructure.',
    items: [
      { title: 'No document photos', body: 'Only extracted fields and MRZ text are kept. Passport and ID images are never stored.' },
      { title: 'Tenant isolation', body: 'Database-level row security keeps each campsite’s records separated.' },
      { title: 'Audit trail', body: 'Important guest-record changes carry an actor, timestamp and change history.' },
      { title: 'EU-oriented infrastructure', body: 'The deployment architecture is designed around EU data residency and controlled subprocessors.' },
    ],
  },
  cta: {
    eyebrow: 'Ready for a calmer reception?',
    title: 'Bring every guest stay into one clear flow.',
    body: 'Create your campsite workspace and start with the team you already have.',
    primary: 'Register your campsite',
    secondary: 'Already using CampReg? Sign in',
  },
  footer: {
    tagline: 'Guest operations for campsites in Austria and the Czech Republic.',
    copyright: 'CampReg. All rights reserved.',
    top: 'Back to top',
  },
};

export type SiteContent = typeof en;

const de: SiteContent = {
  meta: {
    title: 'CampReg — Gästemanagement für Campingplätze',
    description:
      'Buchungen, Vorab-Check-in, Gästeregister, Fristen, Ortstaxe und Auswertungen für Campingplätze in Österreich und Tschechien.',
  },
  nav: {
    product: 'Produkt',
    workflow: 'Ablauf',
    countries: 'Länder',
    trust: 'Datenschutz',
    signIn: 'Anmelden',
    register: 'Campingplatz registrieren',
    menu: 'Navigation öffnen',
    language: 'Sprache ändern',
  },
  hero: {
    eyebrow: 'Gästemanagement, gemacht für Campingplätze',
    title: 'Jeder Aufenthalt sicher im Griff.',
    body: 'CampReg vereint Buchungen, Vorab-Check-in, Gästeregister, Fristen, Ortstaxe und Auswertungen in einem ruhigen Arbeitsbereich.',
    primary: 'Campingplatz registrieren',
    secondary: 'So funktioniert es',
    proof: ['Österreich & Tschechien', 'Keine Ausweisfotos gespeichert', 'English · Deutsch · Čeština'],
    imageAlt: 'CampReg-Buchungsübersicht mit fiktiven Reservierungen eines Campingplatzes',
  },
  outcomes: [
    { value: 'Ein', label: 'gemeinsamer Arbeitsbereich von der Buchung bis zur Abreise' },
    { value: 'Klare', label: 'Fristen und Aufgaben für das ganze Team' },
    { value: 'Ruhige', label: 'Rezeption auch an starken Anreisetagen' },
  ],
  product: {
    eyebrow: 'Ein verbundener Arbeitstag',
    title: 'Alles, was Ihr Team für einen guten Empfang braucht.',
    body: 'Ersetzen Sie einzelne Formulare, Tabellen und Last-Minute-Kontrollen durch einen verlässlichen Ablauf.',
    features: [
      { number: '01', title: 'Buchungen & Vorab-Anreise', body: 'Legen Sie Aufenthalte an, senden Sie persönliche Check-in-Links und sehen Sie vor der Anreise, welche Angaben vollständig sind.', accent: 'Buchungen sind bereit, bevor die Schlange entsteht.' },
      { number: '02', title: 'Schneller Check-in', body: 'Lesen Sie MRZ-Daten ein, bestätigen Sie Pflichtfelder und erfassen Sie österreichische Gästesignaturen in einem fokussierten Ablauf.', accent: 'Weniger tippen. Mehr Zeit für den Gast.' },
      { number: '03', title: 'Register & Fristen', body: 'Halten Sie gesetzliche Gästedaten durchsuchbar und erkennen Sie fällige, überfällige und erledigte Aufgaben.', accent: 'Der nächste Schritt bleibt immer sichtbar.' },
      { number: '04', title: 'Ortstaxe & Statistiken', body: 'Pflegen Sie gültige Tarife, prüfen Sie Monatssummen und verstehen Sie Auslastung und Herkunftsmärkte.', accent: 'Zahlen, die mit dem Register übereinstimmen.' },
      { number: '05', title: 'Teams mit klaren Rollen', body: 'Geben Sie Eigentümern, Leitung und Rezeption genau den Zugriff, den sie brauchen – ohne Sammelkonto.', accent: 'Ein Arbeitsbereich passend zu Ihrem Team.' },
      { number: '06', title: 'Exporte & Buchungs-API', body: 'Exportieren Sie Registerdaten und binden Sie externe Buchungsquellen über mandantenbezogene API-Schlüssel an.', accent: 'Ihre Daten bleiben nutzbar und portabel.' },
    ],
  },
  workflow: {
    eyebrow: 'Eine einfachere Anreise',
    title: 'Von der Reservierung zum registrierten Gast in drei klaren Schritten.',
    imageAlt: 'CampReg-Gästeregister mit fiktiven Einträgen und Registrierungsstatus',
    steps: [
      { number: '1', title: 'Buchung anlegen oder empfangen', body: 'Erfassen Sie den Aufenthalt in CampReg oder übermitteln Sie ihn über die Buchungs-API.' },
      { number: '2', title: 'Gäste vorbereiten lassen', body: 'Ein persönlicher Link erfasst die Angaben vor der Anreise auf dem eigenen Smartphone.' },
      { number: '3', title: 'Prüfen und willkommen heißen', body: 'Die Rezeption bestätigt den Eintrag, klärt Ausnahmen und behält alle Fristen im Blick.' },
    ],
  },
  countries: {
    eyebrow: 'Lokale Vorgaben, ein Produkt',
    title: 'Für Österreich und Tschechien entwickelt.',
    body: 'Länderspezifische Felder und Abläufe helfen Ihrem Team, die richtigen Angaben zu erfassen – ohne die Rezeption zur Rechtsabteilung zu machen.',
    at: { name: 'Österreich', label: 'AT', title: 'Gästeverzeichnis ohne Papierchaos.', points: ['Gästesignaturen', '24-Stunden-Status', 'Meldezettel-Hinweise bei Langzeitaufenthalt', 'Ortstaxen-Abrechnungen'] },
    cz: { name: 'Tschechien', label: 'CZ', title: 'Ein klarerer Weg durch die Gästemeldung.', points: ['Aufzeichnungen ausländischer Gäste', 'Fristen nach Arbeitstagen', 'Register- und CSV-Exporte', 'Ortstaxen-Abrechnungen'] },
    note: 'CampReg unterstützt betriebliche Compliance-Abläufe. Die Anwendung ersetzt keine Auskunft Ihrer Gemeinde oder Rechtsberatung.',
  },
  trust: {
    eyebrow: 'Datenschutz mitgedacht',
    title: 'Gästedaten geschützt und nachvollziehbar halten.',
    body: 'CampReg ist für sensible Meldedaten konzipiert – mit praktischen Schutzmaßnahmen im Produkt und in der Infrastruktur.',
    items: [
      { title: 'Keine Ausweisfotos', body: 'Gespeichert werden nur ausgelesene Felder und MRZ-Text. Pass- und Ausweisbilder werden nie abgelegt.' },
      { title: 'Mandantentrennung', body: 'Zeilenbasierte Sicherheit in der Datenbank trennt die Datensätze jedes Campingplatzes.' },
      { title: 'Änderungsprotokoll', body: 'Wichtige Änderungen an Gästedaten enthalten Urheber, Zeitpunkt und Änderungshistorie.' },
      { title: 'EU-orientierte Infrastruktur', body: 'Die Bereitstellung ist auf EU-Datenresidenz und kontrollierte Unterauftragsverarbeiter ausgelegt.' },
    ],
  },
  cta: {
    eyebrow: 'Bereit für eine ruhigere Rezeption?',
    title: 'Bringen Sie jeden Aufenthalt in einen klaren Ablauf.',
    body: 'Erstellen Sie den Arbeitsbereich für Ihren Campingplatz und starten Sie mit Ihrem bestehenden Team.',
    primary: 'Campingplatz registrieren',
    secondary: 'CampReg bereits im Einsatz? Anmelden',
  },
  footer: {
    tagline: 'Gästemanagement für Campingplätze in Österreich und Tschechien.',
    copyright: 'CampReg. Alle Rechte vorbehalten.',
    top: 'Nach oben',
  },
};

const cs: SiteContent = {
  meta: {
    title: 'CampReg — Evidence hostů pro kempy',
    description:
      'Rezervace, online předcheck-in, evidence hostů, termíny, poplatky a přehledy pro kempy v Česku a Rakousku.',
  },
  nav: {
    product: 'Produkt',
    workflow: 'Jak funguje',
    countries: 'Země',
    trust: 'Bezpečnost',
    signIn: 'Přihlásit se',
    register: 'Registrovat kemp',
    menu: 'Otevřít navigaci',
    language: 'Změnit jazyk',
  },
  hero: {
    eyebrow: 'Evidence hostů vytvořená pro kempy',
    title: 'Každý pobyt hosta pod kontrolou.',
    body: 'CampReg spojuje rezervace, online předcheck-in, evidenci hostů, termíny, místní poplatky a přehledy do jednoho klidného pracovního prostoru.',
    primary: 'Registrovat kemp',
    secondary: 'Jak to funguje',
    proof: ['Česko a Rakousko', 'Bez ukládání fotografií dokladů', 'English · Deutsch · Čeština'],
    imageAlt: 'Přehled rezervací CampReg s fiktivními pobyty v kempu',
  },
  outcomes: [
    { value: 'Jedno', label: 'sdílené místo od rezervace po odjezd' },
    { value: 'Jasné', label: 'termíny a úkoly pro celý tým' },
    { value: 'Klidná', label: 'recepce i během rušných příjezdů' },
  ],
  product: {
    eyebrow: 'Propojený pracovní den',
    title: 'Vše, co váš tým potřebuje pro hladké přijetí hostů.',
    body: 'Nahraďte roztříštěné formuláře, tabulky a kontroly na poslední chvíli jedním spolehlivým postupem.',
    features: [
      { number: '01', title: 'Rezervace a před příjezdem', body: 'Vytvářejte pobyty, posílejte osobní odkazy k online check-inu a předem sledujte vyplněné údaje.', accent: 'Rezervace je připravená dřív, než vznikne fronta.' },
      { number: '02', title: 'Rychlý check-in na recepci', body: 'Načtěte MRZ, potvrďte povinné údaje a v rakouském provozu získejte podpis hosta v soustředěném postupu.', accent: 'Méně přepisování. Více času pro hosta.' },
      { number: '03', title: 'Evidence a termíny', body: 'Mějte zákonné záznamy snadno dohledatelné a rozlište včasné, blížící se, zmeškané i hotové úkoly.', accent: 'Další krok je vždy na očích.' },
      { number: '04', title: 'Poplatky a statistiky', body: 'Spravujte sazby podle období, kontrolujte měsíční součty a sledujte obsazenost i národnostní strukturu.', accent: 'Čísla, která souhlasí s evidencí.' },
      { number: '05', title: 'Tým a jasné role', body: 'Majitelům, vedoucím i recepci nastavte správný přístup bez sdílení jediného účtu.', accent: 'Pracovní prostor podle vašeho týmu.' },
      { number: '06', title: 'Exporty a rezervační API', body: 'Stáhněte data z evidence a propojte externí zdroje rezervací pomocí API klíčů konkrétního kempu.', accent: 'Vaše data zůstávají užitečná a přenositelná.' },
    ],
  },
  workflow: {
    eyebrow: 'Jednodušší příjezd',
    title: 'Od rezervace k evidovanému hostu ve třech jasných krocích.',
    imageAlt: 'Evidence hostů CampReg s fiktivními záznamy a stavy registrace',
    steps: [
      { number: '1', title: 'Vytvořte nebo přijměte rezervaci', body: 'Přidejte pobyt v CampRegu nebo jej odešlete přes rezervační API.' },
      { number: '2', title: 'Nechte hosty připravit údaje', body: 'Osobní odkaz shromáždí informace před příjezdem přímo v telefonu hosta.' },
      { number: '3', title: 'Zkontrolujte a přivítejte', body: 'Recepce záznam potvrdí, vyřeší výjimky a stále vidí všechny termíny.' },
    ],
  },
  countries: {
    eyebrow: 'Místní požadavky, jeden produkt',
    title: 'Navrženo pro Česko a Rakousko.',
    body: 'Pole a postupy podle země pomáhají týmu získat správné údaje, aniž by se z recepčních museli stát odborníci na legislativu.',
    at: { name: 'Rakousko', label: 'AT', title: 'Gästeverzeichnis bez papírového chaosu.', points: ['Podpisy hostů', 'Stav 24hodinové lhůty', 'Upozornění na Meldezettel u dlouhých pobytů', 'Přehledy místních poplatků'] },
    cz: { name: 'Česko', label: 'CZ', title: 'Přehlednější cesta evidencí cizinců.', points: ['Záznamy zahraničních hostů', 'Termíny podle pracovních dnů', 'Export evidence a CSV', 'Přehledy místních poplatků'] },
    note: 'CampReg podporuje provozní postupy související s evidencí. Nenahrazuje stanovisko úřadu ani právní poradenství.',
  },
  trust: {
    eyebrow: 'Soukromí už v návrhu',
    title: 'Data hostů chráněná a dohledatelná.',
    body: 'CampReg je navržen pro citlivé evidenční údaje a obsahuje praktické ochrany v produktu i infrastruktuře.',
    items: [
      { title: 'Bez fotografií dokladů', body: 'Ukládají se pouze načtené údaje a MRZ text. Fotografie pasů ani občanských průkazů se neukládají.' },
      { title: 'Oddělení kempů', body: 'Řádkové zabezpečení databáze odděluje záznamy každého kempu.' },
      { title: 'Auditní stopa', body: 'Důležité změny údajů hosta obsahují autora, čas a historii změny.' },
      { title: 'Infrastruktura orientovaná na EU', body: 'Architektura nasazení počítá s umístěním dat v EU a kontrolovanými dodavateli.' },
    ],
  },
  cta: {
    eyebrow: 'Chcete klidnější recepci?',
    title: 'Spojte každý pobyt do jednoho jasného postupu.',
    body: 'Vytvořte pracovní prostor pro svůj kemp a začněte s týmem, který už máte.',
    primary: 'Registrovat kemp',
    secondary: 'CampReg už používáte? Přihlásit se',
  },
  footer: {
    tagline: 'Evidence hostů pro kempy v Česku a Rakousku.',
    copyright: 'CampReg. Všechna práva vyhrazena.',
    top: 'Zpět nahoru',
  },
};

export const content: Record<Locale, SiteContent> = { en, de, cs };
