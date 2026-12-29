import { Request, Response } from 'express';
import * as authService from '../services/auth.service';

export async function register(req: Request, res: Response) {
  res.status(201).json({ data: await authService.register(req.body) });
}

export async function login(req: Request, res: Response) {
  res.status(200).json({ data: await authService.login(req.body) });
}

export async function refresh(req: Request, res: Response) {
  res.status(200).json({ data: await authService.refresh(req.body.refreshToken) });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(req.body.refreshToken);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  res.status(200).json({ data: await authService.getMe(req.user!.id) });
}
