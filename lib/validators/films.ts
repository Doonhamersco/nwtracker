import { z } from "zod";
import { isHalfStarRating } from "@/lib/films/rating";
import { uniqueTags } from "@/lib/films/tags";
import { normaliseIsoDate } from "@/lib/spending/dates";

const isoDate = z
  .string()
  .refine((value) => normaliseIsoDate(value) === value, "must be YYYY-MM-DD");

const posterUrl = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (value) => value === "" || /^https?:\/\//i.test(value),
    "poster URL must start with http:// or https://"
  );

const rating = z
  .number()
  .refine(isHalfStarRating, "rating must be a half-star value from 0.5 to 5.0");

const tags = z
  .array(z.string().trim().min(1).max(40))
  .max(20)
  .transform((value) => uniqueTags(value));

const filmFields = {
  title: z.string().trim().min(1).max(255),
  releaseYear: z.number().int().min(1880).max(2100).nullable().optional(),
  posterUrl: posterUrl.nullable().optional(),
  watchedDate: isoDate,
  rating: rating.nullable().optional(),
  liked: z.boolean().optional(),
  rewatch: z.boolean().optional(),
  tags: tags.optional(),
  review: z.string().trim().max(5000).nullable().optional(),
};

export const createFilmSchema = z.object(filmFields);

export const updateFilmSchema = z
  .object({
    title: filmFields.title.optional(),
    releaseYear: filmFields.releaseYear,
    posterUrl: filmFields.posterUrl,
    watchedDate: isoDate.optional(),
    rating: filmFields.rating,
    liked: filmFields.liked,
    rewatch: filmFields.rewatch,
    tags: filmFields.tags,
    review: filmFields.review,
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "No changes",
  });

export type CreateFilmInput = z.infer<typeof createFilmSchema>;
export type UpdateFilmInput = z.infer<typeof updateFilmSchema>;
