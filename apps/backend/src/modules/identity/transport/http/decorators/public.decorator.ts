/*
 * Marks endpoints as public, allowing requests
 * without an authenticated application session.
 */

/* Metadata allows to associate additional information to some controller or method. In this case,
the metadata is used by the global authentication guard to determine whether a request should
be authenticated or not. */
import { SetMetadata } from '@nestjs/common';

// Metadata key used by the global authentication guard.
export const IS_PUBLIC_KEY = 'isPublic';

// Marks a controller or endpoint as publicly accessible.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);