// Calendar days: the lunar days a mandir's calendar marks (Ekadashi,
// Purnima, Amavasya, Sankashti, a Gujarati tithi like "Nom (Posh Sud)"),
// and the observances in a Vaishnava calendar (an acharya's appearance
// day, a vrata beginning). Websites list dozens a year, all day, and Toran
// put them on as events: a third of What's on was days like these, which
// nobody goes to as an event (decision 0049). They stay on the mandir's own
// page, folded away, and in its calendar feed, but not in What's on and the
// lists built from it.
//
// Only an all-day listing whose name is just such a day counts. One with a
// time ("Ekadashi bhajan, 7pm") is an event, and so is a festival that
// shares a word: Ganesh Chaturthi, Ram Navami, Karthigai Deepam, Gita
// Jayanti. Pure, so it's tested on its own.

const DAY_WORDS = new RegExp(
  [
    "eka?dash?[iy]",
    "ekadasi",
    "ekathasi",
    "dwadashi",
    "dvadashi",
    "mahadvadasi",
    "purnima",
    "poornima",
    "pournami",
    "punam",
    "poonam",
    "full moon",
    "new moon",
    "amavas(?:ya|yai|ai)?",
    "amaavas(?:ya)?",
    "sankashti",
    "sankatahara",
    "sankadahara",
    "chaturthi",
    "chathurthi",
    "chaturdashi",
    "masik shivr[a]?tri",
    "pradosh(?:am)?",
    "prathosam",
    "pirathosh(?:a|am)",
    "karthigai",
    "krithikai",
    "kiruthigai",
    "krittika",
    // The day the sun enters a month's sign: "Sankranti (Magha)". Makar
    // Sankranti, a festival, isn't written this way.
    "^sankranti \\(",
    "shashthi",
    "sashti",
    "ashtami",
    "navami",
    "tithi",
    "thithi",
    // A Gujarati calendar's days: "Nom (Posh Sud)", "Atham/Nom (Fagan
    // Sud)", "Punam (Maha Sud)", "Ekadashi/Baras (Posh Sud)".
    "\\((?:[a-z]+ )?(?:sud|vad)\\)",
    "\\bbaras\\b",
    "\\batham\\b",
    "\\bnom\\b",
    // A Vaishnava calendar's observances.
    "(?:--|–|—)\\s*(?:appearance|disappearance)",
    "\\b(?:appearance|disappearance) day\\b",
    "^(?:appearance|disappearance) of\\b",
    "\\barrival in\\b",
    "\\bmonth (?:begins|ends)\\b",
    "\\bmonth of caturmasya\\b",
    "\\bmilk fast\\b",
    // A public holiday in a mandir's calendar, on its own.
    "^(?:christmas(?: day)?|boxing day|new year'?s (?:eve|day)|republic day|independence day)$",
    "\\bvrata (?:begins|ends)\\b",
    "\\bfasting for\\b",
    "\\bbreak fast\\b",
    "\\bviratham\\b",
  ].join("|"),
  "i",
);

// A festival or an occasion people go to, though it shares a day's word.
const OCCASIONS = new RegExp(
  [
    "guru",
    "radhas?h?tami",
    "ganesh",
    "ganesa",
    "vinaya",
    "janmas?h?tami",
    "gokulashtami",
    "ram(?:a)?\\s*navami",
    "maha\\s*navami",
    "durga\\s*ashtami",
    "deepam",
    "deepa",
    "jayanth?i",
    "holi",
    "diwali",
    "deepavali",
    "navaa?ratri",
    "vaikunt",
    "vaikunda",
    "mokshada",
    "nirjala",
    "devshayani",
    "prabodhini",
    "utsav",
    "celebration",
    "puja",
    "pooja",
    "havan",
    "yagna",
    "yajna",
    "homam",
    "abhishek",
    "\\bkatha\\b",
    "bhajan",
    "kirtan",
    "satsang",
    "\\baa?rti\\b",
    "darshan",
    "\\bprasad",
    "\\blunch\\b",
    "\\bdinner\\b",
    "\\bmeals?\\b",
    "\\bclass(?:es)?\\b",
    "\\btalks?\\b",
    "\\bprogram(?:me)?s?\\b",
  ].join("|"),
  "i",
);

export function isCalendarDay(event: {
  title: string;
  all_day: boolean;
}): boolean {
  if (!event.all_day) return false;
  const title = event.title.trim();
  return DAY_WORDS.test(title) && !OCCASIONS.test(title);
}
