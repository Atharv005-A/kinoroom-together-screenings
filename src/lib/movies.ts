import posterBunny from "@/assets/poster-bunny.jpg";
import posterDeepDrift from "@/assets/poster-deep-drift.jpg";
import posterElephantsDream from "@/assets/poster-elephants-dream.jpg";
import posterSintel from "@/assets/poster-sintel.jpg";

export interface Movie {
  readonly id: string;
  readonly title: string;
  readonly year: number;
  readonly genre: string;
  readonly runtimeLabel: string;
  readonly synopsis: string;
  readonly director: string;
  readonly streamUrl: string;
  readonly poster: string;
}

export const FEATURED_MOVIE: Movie = {
  id: "sintel",
  title: "Sintel",
  year: 2010,
  genre: "Fantasy Adventure",
  runtimeLabel: "HD Preview",
  synopsis:
    "A lone wanderer crosses harsh mountain wastes in search of a lost baby dragon she once nursed back to health.",
  director: "Colin Levy",
  streamUrl: "https://media.w3.org/2010/05/sintel/trailer_hd.mp4",
  poster: posterSintel,
};

export const MOVIES: ReadonlyArray<Movie> = [
  FEATURED_MOVIE,
  {
    id: "big-buck-bunny",
    title: "Big Buck Bunny",
    year: 2008,
    genre: "Animated Comedy",
    runtimeLabel: "10 min",
    synopsis:
      "A gentle giant woodland rabbit turns the tables on three mischievous forest rodents after they ruin his quiet morning.",
    director: "Sacha Goedegebure",
    streamUrl: "https://media.w3.org/2010/05/bunny/movie.mp4",
    poster: posterBunny,
  },
  {
    id: "elephants-dream",
    title: "Elephants Dream",
    year: 2006,
    genre: "Surreal Sci-Fi",
    runtimeLabel: "11 min",
    synopsis:
      "Two travelers explore an endless, shifting mechanical world where perception and reality collide.",
    director: "Bassam Kurdali",
    streamUrl: "https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4",
    poster: posterElephantsDream,
  },
  {
    id: "deep-drift",
    title: "Deep Drift",
    year: 2024,
    genre: "Ocean Ambient",
    runtimeLabel: "720p Loop",
    synopsis:
      "Translucent bioluminescent jellyfish glide effortlessly through midnight ocean currents in crisp high definition.",
    director: "Open Reef Collective",
    streamUrl:
      "https://test-videos.co.uk/vids/jellyfish/mp4/h264/720/Jellyfish_720_10s_1MB.mp4",
    poster: posterDeepDrift,
  },
];

export function getMovieById(movieId: string): Movie {
  const match = MOVIES.find((movie) => movie.id === movieId);
  if (match === undefined) {
    return FEATURED_MOVIE;
  }
  return match;
}