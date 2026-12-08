import { Router } from "express";
import { getPublicEventBySlug } from "../controllers/public.controller.js";

const router = Router();

router.get("/events/:slug", getPublicEventBySlug);

export default router;
