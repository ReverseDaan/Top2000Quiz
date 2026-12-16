// Vaste lijst voor de muziekquiz (Instellingen → Muziekquiz). Volgorde = speelvolgorde.
// must: de gevonden versie moet hierop lijken (artiest, titel of album), anders staat er een waarschuwing bij.
(function (root) {
  const SETLIST = {
    title: 'The Chain',
    songs: [
      { a: 'Timbaland ft. Keri Hilson', t: 'The Way I Are', y: 2007 },
      { a: 'Lost Frequencies', t: 'Are You With Me', y: 2014 },
      { a: 'Sean Kingston', t: 'Me Love', y: 2007 },
      { a: 'Ellie Goulding', t: 'Love Me Like You Do', y: 2015 },
      { a: 'Band Aid 20', t: "Do They Know It's Christmas?", y: 2004, must: 'band aid 20|2004' },
      { a: 'Coldplay', t: 'Christmas Lights', y: 2010 },
      { a: 'The Doors', t: 'Light My Fire', y: 1967 },
      { a: 'James Taylor', t: 'Fire And Rain', y: 1970 },
      { a: 'DJ Paul Elstak', t: 'Rainbow In The Sky', y: 1995 },
      { a: 'Paul Kalkbrenner & Fritz Kalkbrenner', t: 'Sky And Sand', y: 2009 }
    ]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SETLIST; else root.Setlist = SETLIST;
})(typeof window !== 'undefined' ? window : this);
