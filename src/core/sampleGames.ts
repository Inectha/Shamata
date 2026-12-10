import type { RepertoireChapter } from '../types/chess';

export const FEATURED_STUDY_PGN = `[Event "Hoogovens Wijk aan Zee"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[Round "4"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[Result "1-0"]
[WhiteElo "2812"]
[BlackElo "2700"]
[ECO "B07"]
[Opening "Pirc Defense"]

{Welcome to Shamata. This annotated Grandmaster masterpiece includes nested sidelines so you can explore the variation tree and multi-engine studio immediately.}
1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 (5... O-O 6. O-O-O c6 7. Bh6 {The direct attacking plan against the fianchetto bishop.}) 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 $3 {The legendary rook sacrifice that launches a king hunt across the entire board.} (24. Qxd6 Rxd6 25. Re7+ Kb6 $15 {Without the sacrifice Black keeps the initiative.}) 24... cxd4 (24... Kb6 {The cold-blooded human refusal.} 25. Nb3 Nxd5 26. Qxf7 Rhf8 27. Qg7 $13) 25. Re7+ $1 Kb6 (25... Qxe7 26. Qxd4+ Kb8 27. Qb6+ Bb7 28. Nc6+ Ka8 29. Qa7#) 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 (31... Rd1+ 32. Kb2 Ra8 33. Qb6 $18) 32. Qxa6+ Kxb4 33. c3+ $1 Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 $1 Rd2 37. Rd7 $1 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`;

export const BUILTIN_GM_DATABASE_PGN = `${FEATURED_STUDY_PGN}

[Event "FIDE World Championship"]
[Site "Astana KAZ"]
[Date "2023.04.16"]
[Round "6"]
[White "Ding Liren"]
[Black "Ian Nepomniachtchi"]
[Result "1-0"]
[WhiteElo "2788"]
[BlackElo "2795"]
[ECO "D02"]
[Opening "London System"]

1. d4 Nf6 2. Nf3 d5 3. Bf4 c5 4. e3 Nc6 5. Nbd2 cxd4 6. exd4 Bf5 7. c3 e6 8. Bb5 Bd6 9. Bxd6 Qxd6 10. O-O O-O 11. Re1 h6 12. Ne5 Ne7 13. a4 a6 14. Bf1 Nd7 15. Nxd7 Qxd7 16. a5 Qc7 17. Qf3 Rfc8 18. Ra3 Bg6 19. Nb3 Nc6 20. Qg3 Qe7 21. h4 Re8 22. Nc5 e5 23. Rb3 Nxa5 24. Rxe5 Qf6 25. Ra3 Nc4 26. Bxc4 dxc4 27. h5 Bc2 28. Nxb7 Qb6 29. Nd6 Rxe5 30. Qxe5 Qxb2 31. Ra5 Qxc3 32. Rc5 Kh7 33. Rxc4 Qa1+ 34. Kh2 Bb3 35. Rc7 Be6 36. Nxf7 Bxf7 37. Rxf7 Rg8 38. Qf5+ Kh8 39. Qf4 Qa2 40. Qd6 Qxf7 41. Qxa6 Qf4+ 1-0

[Event "Tata Steel Masters"]
[Site "Wijk aan Zee NED"]
[Date "2024.01.20"]
[Round "7"]
[White "Anish Giri"]
[Black "Alireza Firouzja"]
[Result "1-0"]
[WhiteElo "2749"]
[BlackElo "2759"]
[ECO "B90"]
[Opening "Sicilian Defense: Najdorf"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 h5 9. Qd2 Nbd7 10. Nd5 Bxd5 11. exd5 g6 12. Be2 Bg7 13. O-O O-O 14. Kh1 Re8 15. c4 b6 16. Rae1 Nh7 17. Bd3 f5 18. Bc2 Nhf6 19. Nc1 Rc8 20. b3 b5 21. cxb5 axb5 22. Ne2 Nb6 23. Bxb6 Qxb6 24. Bd3 Kh7 25. Nc3 b4 26. Na4 Qd4 27. Rd1 Bh6 28. Qe2 Qa7 29. Bb5 Red8 30. Bc6 Be3 31. Rd3 Bd4 32. Qd2 Rb8 33. f4 1-0

[Event "FIDE World Championship"]
[Site "Dubai UAE"]
[Date "2021.12.03"]
[Round "6"]
[White "Magnus Carlsen"]
[Black "Ian Nepomniachtchi"]
[Result "1-0"]
[WhiteElo "2855"]
[BlackElo "2782"]
[ECO "E04"]
[Opening "Catalan Opening"]

1. d4 Nf6 2. Nf3 d5 3. g3 e6 4. Bg2 Be7 5. O-O O-O 6. b3 c5 7. dxc5 Bxc5 8. c4 dxc4 9. Qc2 Qe7 10. Nbd2 Nc6 11. Nxc4 b5 12. Nce5 Nb4 13. Qb2 Bb7 14. a3 Nc6 15. Nd3 Bb6 16. Bg5 Rfd8 17. Bxf6 gxf6 18. Rac1 Nd4 19. Nxd4 Bxd4 20. Qa2 Bxg2 21. Kxg2 Qb7+ 22. Kg1 Qe4 23. Qc2 a5 24. Rfd1 Kg7 25. Rd2 Rac8 26. Qxc8 Rxc8 27. Rxc8 Qd5 28. b4 a4 29. e3 Be5 30. h4 h5 31. Kh2 Bb2 32. Rc5 Qd6 33. Rd1 Bxa3 34. Rxb5 Qd7 35. Rc5 e5 36. Rc2 Qd5 37. Rdd2 Qb3 38. Ra2 e4 39. Nc5 Qxb4 40. Nxe4 Qb3 41. Rac2 Bf8 42. Nc5 Qb5 43. Nd3 a3 44. Nf4 Qa5 45. Ra2 Bb4 46. Rd3 Kh6 47. Rd5 Qa4 48. Rxh5+ Kg7 49. Rd5 Qb3 50. Rdd2 Bxd2 51. Rxd2 Qb1 1-0

[Event "FIDE Candidates Tournament"]
[Site "Toronto CAN"]
[Date "2024.04.20"]
[Round "13"]
[White "Dommaraju Gukesh"]
[Black "Alireza Firouzja"]
[Result "1-0"]
[WhiteElo "2743"]
[BlackElo "2760"]
[ECO "C65"]
[Opening "Ruy Lopez: Berlin Defense"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. d3 Bc5 5. Bxc6 dxc6 6. Nbd2 Bg4 7. h3 Bh5 8. a3 Nd7 9. b4 Bd6 10. Nc4 f6 11. Qe2 Nb6 12. Ne3 Qd7 13. g4 Bf7 14. Bb2 Na4 15. Bc1 g6 16. g5 f5 17. exf5 gxf5 18. Ng4 O-O-O 19. Nf6 Qe6 20. c4 Be7 21. Qxe5 Rxd3 22. Bf4 Bd6 23. Qxe6+ Bxe6 24. Bxd6 Rxd6 25. O-O Bxc4 26. Rfe1 h6 27. Re7 hxg5 28. Nxg5 Rf8 29. Ngh7 Rh8 30. Rae1 b6 31. Kh2 Kb7 32. Kg3 1-0

[Event "Sinquefield Cup"]
[Site "Saint Louis USA"]
[Date "2014.08.30"]
[Round "4"]
[White "Fabiano Caruana"]
[Black "Magnus Carlsen"]
[Result "1-0"]
[WhiteElo "2801"]
[BlackElo "2877"]
[ECO "C65"]
[Opening "Ruy Lopez: Berlin Defense"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. d3 Bc5 5. c3 O-O 6. O-O Re8 7. Re1 a6 8. Ba4 h6 9. Nbd2 Ba7 10. Nf1 b5 11. Bc2 d5 12. exd5 Qxd5 13. Be3 Bg4 14. Bxa7 Bxf3 15. Qxf3 Qxf3 16. gxf3 Rxa7 17. f4 Raa8 18. fxe5 Nxe5 19. Kg2 Rad8 20. d4 Nc4 21. Rxe8+ Rxe8 22. b3 Nd6 23. Ne3 Nde4 24. Bxe4 Nxe4 25. Rc1 c6 26. c4 b4 27. d5 cxd5 28. c5 Nc3 29. c6 Rc8 30. Nxd5 Nxd5 31. Rc5 Nf4+ 32. Kf3 Ne6 33. Rc4 Kf8 34. Ke4 1-0

[Event "Tilburg Interpolis"]
[Site "Tilburg NED"]
[Date "1991.10.22"]
[Round "4"]
[White "Viswanathan Anand"]
[Black "Garry Kasparov"]
[Result "1-0"]
[WhiteElo "2650"]
[BlackElo "2800"]
[ECO "B84"]
[Opening "Sicilian Defense: Scheveningen"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e6 6. Be2 a6 7. O-O Be7 8. f4 O-O 9. Kh1 Qc7 10. a4 Nc6 11. Be3 Re8 12. Bf3 Rb8 13. Qd2 Bd7 14. Nb3 b6 15. g4 Bc8 16. g5 Nd7 17. Qf2 Bf8 18. Bg2 Bb7 19. Rad1 g6 20. Bc1 Rbc8 21. Rd3 Nb4 22. Rh3 Bg7 23. Be3 Re7 24. Kg1 Rce8 25. Rd1 f5 26. gxf6 Nxf6 27. Rg3 Rf7 28. Bxb6 Qb8 29. Be3 Nh5 30. Rg4 Nf6 31. Rh4 g5 32. fxg5 Ng4 33. Qd2 Nxe3 34. Qxe3 Nxc2 35. Qb6 Ba8 36. Rxd6 Rb7 37. Qxa6 Rxb3 38. Rxe6 Rxb2 39. Qc4 Kh8 40. e5 Qa7+ 41. Kh1 Bxg2+ 42. Kxg2 Nd4+ 43. Kh3 Nxe6 1-0

[Event "Dortmund Sparkassen"]
[Site "Dortmund GER"]
[Date "2002.07.14"]
[Round "8"]
[White "Vladimir Kramnik"]
[Black "Peter Leko"]
[Result "1-0"]
[WhiteElo "2807"]
[BlackElo "2722"]
[ECO "E15"]
[Opening "Queen's Indian Defense"]

1. d4 Nf6 2. c4 e6 3. Nf3 b6 4. g3 Ba6 5. b3 Bb4+ 6. Bd2 Be7 7. Bg2 c6 8. Bc3 d5 9. Ne5 Nfd7 10. Nxd7 Nxd7 11. Nd2 O-O 12. O-O Rc8 13. e4 c5 14. exd5 exd5 15. dxc5 dxc4 16. c6 cxb3 17. Re1 b2 18. Bxb2 Nc5 19. Nc4 Bxc4 20. Qg4 Bg5 21. Qxc4 Nd3 22. Ba3 Nxe1 23. Rxe1 Re8 24. Rxe8+ Qxe8 25. Bd5 Bd8 26. Bd6 Bc7 27. Bxc7 Rxc7 28. Qf4 Qe7 29. Kg2 Kf8 30. h4 h6 31. a4 Kg8 32. h5 Kf8 33. Qf5 Kg8 34. Be4 Kf8 35. Qh7 Qe5 36. Bf3 Qa1 37. Qh8+ Ke7 38. Qb8 Qe5 39. a5 bxa5 40. Kg1 a4 41. Qb4+ Qd6 42. Qxa4 1-0`;

export const DEFAULT_REPERTOIRE_CHAPTERS: RepertoireChapter[] = [
  {
    id: 'rep_italian_white',
    title: 'White: Giuoco Pianissimo (c3 & d3)',
    side: 'w',
    eco: 'C53',
    notes: 'Modern GM mainline: flexible buildup with c3, d3, Nbd2-f1-g3 and a4.',
    updatedAt: Date.now(),
    pgn: `[Event "White Repertoire: Giuoco Pianissimo"]
[White "White Repertoire"]
[Black "*"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 (3... Nf6 4. d3 Be7 5. O-O O-O 6. Re1 d6 7. a4 {Controls b5 and prepares Nbd2.}) 4. c3 Nf6 5. d3 d6 6. O-O a5 (6... O-O 7. Re1 a5 8. Nbd2 Ba7 9. Nf1) 7. Re1 Ba7 8. Na3 O-O 9. Nc2 *`,
  },
  {
    id: 'rep_najdorf_black',
    title: 'Black: Sicilian Najdorf (6.Be3 e5)',
    side: 'b',
    eco: 'B90',
    notes: 'Active counterplay against the English Attack with 6...e5 and 8...h5.',
    updatedAt: Date.now(),
    pgn: `[Event "Black Repertoire: Najdorf"]
[White "*"]
[Black "Black Repertoire"]
[Result "*"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 (6. Bg5 e6 7. f4 Be7 8. Qf3 Qc7 9. O-O-O Nbd7) 6... e5 7. Nb3 Be6 8. f3 h5 9. Qd2 Nbd7 10. O-O-O Rc8 *`,
  },
  {
    id: 'rep_catalan_white',
    title: 'White: Catalan Opening (4.Bg2)',
    side: 'w',
    eco: 'E04',
    notes: 'Long-term pressure along the h1-a8 diagonal with minimal risk.',
    updatedAt: Date.now(),
    pgn: `[Event "White Repertoire: Catalan"]
[White "White Repertoire"]
[Black "*"]
[Result "*"]

1. d4 Nf6 2. c4 e6 3. Nf3 d5 4. g3 Be7 (4... dxc4 5. Bg2 a6 6. O-O Nc6 7. e3 Rb8 8. Nfd2) 5. Bg2 O-O 6. O-O dxc4 7. Qc2 a6 8. a4 Bd7 9. Qxc4 Bc6 10. Bg5 *`,
  },
];
