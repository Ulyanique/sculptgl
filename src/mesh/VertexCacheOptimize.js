// Vertex-cache optimization for Mesh (Tipsy post-transform + pre-transform
// re-indexing; see computeCacheScore's ACMR metric).
//
// Facade re-exporting the three cluster modules so existing imports of
// VertexCacheOptimize keep working.

import VertexCacheScore from 'mesh/VertexCacheScore';
import VertexCachePost from 'mesh/VertexCachePost';
import VertexCachePre from 'mesh/VertexCachePre';

const { computeCacheScore } = VertexCacheScore;
const { optimizePostTransform } = VertexCachePost;
const { optimizePreTransform } = VertexCachePre;

export default { computeCacheScore, optimizePostTransform, optimizePreTransform };
