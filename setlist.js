// Vaste lijsten voor de muziekquiz (Instellingen → Muziekquiz). Volgorde = speelvolgorde.
// must: de gevonden versie moet hierop lijken (artiest, titel of album), anders staat er een waarschuwing bij.
(function (root) {
  const SETLISTS = [{
    id: 'chain', title: 'The Chain',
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
  }, {
    id: 'trein', title: 'Treinen',
    songs: [
      { a: 'Gladys Knight & The Pips', t: 'Midnight Train To Georgia', y: 1973 },
      { a: 'Guus Meeuwis & Vagant', t: 'Per Spoor (Kedeng Kedeng)', y: 1996 },
      { a: 'Dire Straits', t: 'Telegraph Road', y: 1982 },
      { a: 'The Doobie Brothers', t: "Long Train Runnin'", y: 1973 },
      { a: 'John Mayer', t: 'Stop This Train', y: 2006 },
      { a: 'Soul Asylum', t: 'Runaway Train', y: 1993 },
      { a: 'Meghan Trainor', t: 'All About That Bass', y: 2014 },
      { a: 'Kylie Minogue', t: 'The Loco-Motion', y: 1988 },
      { a: 'Train', t: 'Drops Of Jupiter (Tell Me)', y: 2001 },
      { a: 'Ozzy Osbourne', t: 'Crazy Train', y: 1980 }
    ]
  }];
  if (typeof module !== 'undefined' && module.exports) module.exports = SETLISTS; else root.Setlists = SETLISTS;
})(typeof window !== 'undefined' ? window : this);
