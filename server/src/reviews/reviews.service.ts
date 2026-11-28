import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database/database.service';
import { Review, reviews, serviceRequests, garages as garagesTable } from '../infra/database/schema';

@Injectable()
export class ReviewsService {
  constructor(private readonly db: DatabaseService) {}

  async listByGarage(
    garageId: string,
    filters?: { page?: number; limit?: number },
  ): Promise<{ reviews: Review[]; ratingAvg: string | null; totalReviews: number }> {
    const limit = Math.max(1, Math.min(100, filters?.limit ?? 10));
    const page = Math.max(1, filters?.page ?? 1);
    const offset = (page - 1) * limit;
    const rows = await this.db.db
      .select()
      .from(reviews)
      .where(eq(reviews.garageId, garageId))
      .orderBy(sql`${reviews.createdAt} DESC`)
      .limit(limit)
      .offset(offset);

    const [garage] = await this.db.db
      .select({ ratingAvg: garagesTable.ratingAvg, totalReviews: garagesTable.totalReviews })
      .from(garagesTable)
      .where(eq(garagesTable.id, garageId))
      .limit(1);

    return {
      reviews: rows as Review[],
      ratingAvg: garage?.ratingAvg ?? null,
      totalReviews: garage?.totalReviews ?? 0,
    };
  }

  async create(customerId: string, dto: { serviceRequestId: string; rating: number; comment?: string }): Promise<Review> {
    const [sr] = await this.db.db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, dto.serviceRequestId))
      .limit(1);
    if (!sr) throw new NotFoundException('Service request not found');
    if (sr.customerId !== customerId) throw new ForbiddenException('Not your service request');
    if (sr.status !== 'COMPLETED') throw new BadRequestException('Can only review completed service requests');
    if (!Number.isInteger(dto.rating) || dto.rating < 1 || dto.rating > 5) {
      throw new BadRequestException('Rating must be an integer between 1 and 5');
    }
    const existing = await this.db.db.select().from(reviews).where(eq(reviews.serviceRequestId, dto.serviceRequestId)).limit(1);
    if (existing[0]) throw new BadRequestException('This service request has already been reviewed');

    const [review] = await this.db.db
      .insert(reviews)
      .values({
        serviceRequestId: dto.serviceRequestId,
        garageId: sr.garageId,
        customerId,
        rating: dto.rating,
        comment: dto.comment?.trim() || undefined,
      })
      .returning();
    return review as Review;
  }

  async update(reviewId: string, customerId: string, dto: { rating?: number; comment?: string }): Promise<Review> {
    const [review] = await this.db.db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!review) throw new NotFoundException('Review not found');
    if (review.customerId !== customerId) throw new ForbiddenException('Not your review');
    const [updated] = await this.db.db
      .update(reviews)
      .set({
        ...(dto.rating !== undefined ? { rating: dto.rating } : {}),
        ...(dto.comment !== undefined ? { comment: dto.comment?.trim() || undefined } : {}),
      })
      .where(eq(reviews.id, reviewId))
      .returning();
    return updated as Review;
  }

  async delete(reviewId: string, customerId: string): Promise<void> {
    const [review] = await this.db.db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!review) throw new NotFoundException('Review not found');
    if (review.customerId !== customerId) throw new ForbiddenException('Not your review');
    await this.db.db.delete(reviews).where(eq(reviews.id, reviewId));
  }
}
