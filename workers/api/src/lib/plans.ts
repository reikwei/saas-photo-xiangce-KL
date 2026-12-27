import { getPlanDefinition, type Plan } from '@kl-album/shared';
import type { Env } from '../env';

export async function loadPlan(env: Env, planId: string | null | undefined): Promise<Plan> {
  if (planId) {
    const row = await env.DB.prepare('SELECT * FROM plans WHERE id = ?').bind(planId).first<Plan>();
    if (row) return row;
  }
  return getPlanDefinition(planId);
}
