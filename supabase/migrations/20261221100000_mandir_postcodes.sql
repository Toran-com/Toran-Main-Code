-- Postcodes and map positions for mandirs that had none. 30 of the 106
-- mandirs had no position, so they weren't on the map and never came up in
-- "Find events near me", however close they were.
--
-- Each postcode is the one the mandir gives on its own website, except four
-- without one there. Harrow (Sithi Vinayagar) and Bolton (Maninagar Gadi)
-- have their temple's address in the Charity Commission's register; ISKCON
-- Belfast and ISKCON Birmingham in ISKCON's own list of centres. Where the only
-- address found could be somebody's home, it's left out (decision 0006);
-- those mandirs still have no position. Positions are from postcodes.io
-- (ONS Postcode Directory), as when an admin saves a postcode.
--
-- Only fills what's empty, so nothing a committee or Toran has put in is
-- changed.

update public.mandirs m
set postcode = v.postcode, latitude = v.latitude, longitude = v.longitude
from (values
  ('bedford-hindu-temple-and-community-trust', 'MK40 2HX', 52.140503, -0.469527),
  ('chelmsford-hindu-society', 'CM2 9TQ', 51.720127, 0.487765),
  ('chelmsford-sri-srinivasa-perumal-temple', 'CM3 2DL', 51.77511, 0.59063),
  ('colchester-hindu-society', 'CO2 0AA', 51.860474, 0.908418),
  ('hindu-cultural-society-barnet', 'N12 0LX', 51.611503, -0.157591),
  ('indian-community-association-of-dorset-icad-bournemouth', 'BH3 7DB', 50.733516, -1.896414),
  ('indian-community-centre-belfast', 'BT13 1AB', 54.606843, -5.936075),
  ('iskcon-belfast', 'BT17 0HE', 54.562706, -6.018117),
  ('iskcon-birmingham', 'B16 9TB', 52.476012, -1.952646),
  ('laxmi-narayan-temple-hounslow', 'TW3 4JG', 51.47585, -0.366409),
  ('shirdi-saibaba-temple-milton-keynes-dreamsai-milton-keynes', 'MK10 0BA', 52.035377, -0.68817),
  ('shree-krishna-temple-shree-gujarati-hindu-satsang-mandal-coventry', 'CV1 4FB', 52.415808, -1.505229),
  ('shree-swaminarayan-mandir-maninagar-gadi-bolton', 'BL3 5AH', 53.572715, -2.441982),
  ('shree-swaminarayan-temple-gatwick-isso-crawley', 'RH11 0NY', 51.137535, -0.210797),
  ('shri-sithi-vinayagar-thevasthanam-harrow', 'HA1 1TA', 51.587313, -0.334539),
  ('shri-swaminarayan-mandir-london-harrow', 'HA3 9EA', 51.588617, -0.301938)
) as v (slug, postcode, latitude, longitude)
where m.slug = v.slug and m.postcode is null;

-- ISKCON Leicester's postcode was retired in 2012, so it couldn't be put on
-- the map and directions to it could fail. Its website gives the new one.
update public.mandirs
set postcode = 'LE1 6EJ', latitude = 52.634058, longitude = -1.131363
where slug = 'iskcon-leicester' and postcode = 'LE1 6EP';
