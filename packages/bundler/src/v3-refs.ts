import path from 'node:path';
import structuredClone from '@ungap/structured-clone';
import type { AsyncAPIObject, Options as BundlerOptions } from './spec-types';

type SlotKind = 'server' | 'channel' | 'message';

interface ExcludedSlotInfo {
  slotKind: SlotKind;
  isArray: boolean;
  underComponents: boolean;
  isReply: boolean;
}

interface CanonicalTarget {
  docKey: string;
  segments: string[];
  pointer: string;
  key: string;
}

interface ExcludedSlotRef {
  bundledSlotSegments: string[];
  slotKind: SlotKind;
  underComponents: boolean;
  isReply: boolean;
  sourceDocKey: string;
  rawRef: string;
  canonicalTarget: CanonicalTarget;
}

export interface V3ReferenceAnalysis {
  rootDocKey: string;
  targetToBundledPaths: Map<string, string[]>;
  excludedSlots: ExcludedSlotRef[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRefObject(value: unknown): value is Record<string, unknown> & { $ref: string } {
  return isPlainObject(value) && typeof value.$ref === 'string';
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function encodePointerSegment(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function segmentsToPointer(segments: string[]): string {
  if (segments.length === 0) {
    return '#';
  }
  return `#/${segments.map(encodePointerSegment).join('/')}`;
}

export function pointerToSegments(pointer: string): string[] {
  const hashStripped = pointer.startsWith('#') ? pointer.slice(1) : pointer;
  if (!hashStripped || !hashStripped.startsWith('/')) {
    return [];
  }
  return hashStripped
    .slice(1)
    .split('/')
    .map((segment) => decodeURIComponentSafe(segment).replace(/~1/g, '/').replace(/~0/g, '~'));
}

function getBySegments(
  root: unknown,
  segments: string[]
): { found: boolean; value: unknown } {
  let current: unknown = root;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      const idx = Number(segment);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) {
        return { found: false, value: undefined };
      }
      current = current[idx];
    } else if (
      isPlainObject(current) &&
      Object.prototype.hasOwnProperty.call(current, segment)
    ) {
      current = current[segment];
    } else {
      return { found: false, value: undefined };
    }
  }
  return { found: true, value: current };
}

function findDocKey(
  docMap: Record<string, unknown>,
  candidate: string
): string | undefined {
  if (Object.prototype.hasOwnProperty.call(docMap, candidate)) {
    return candidate;
  }

  const decodedCandidate = decodeURIComponentSafe(candidate);
  if (Object.prototype.hasOwnProperty.call(docMap, decodedCandidate)) {
    return decodedCandidate;
  }

  // Handle Windows drive letter casing differences (e.g. c:/ vs C:/)
  const normalizedCandidate = decodedCandidate.replace(
    /^([a-zA-Z]):\//,
    (_, drive: string) => `${drive.toUpperCase()}:/`
  );
  for (const key of Object.keys(docMap)) {
    const normalizedKey = decodeURIComponentSafe(key).replace(
      /^([a-zA-Z]):\//,
      (_, drive: string) => `${drive.toUpperCase()}:/`
    );
    if (normalizedKey === normalizedCandidate) {
      return key;
    }
  }

  return undefined;
}

function resolveCanonicalRef(
  currentDocKey: string,
  rawRef: string,
  docMap: Record<string, unknown>
): CanonicalTarget | undefined {
  const hashIdx = rawRef.indexOf('#');
  const filePart = hashIdx === -1 ? rawRef : rawRef.slice(0, hashIdx);
  const fragmentPart = hashIdx === -1 ? '' : rawRef.slice(hashIdx);
  const segments = pointerToSegments(fragmentPart || '#');
  const pointer = segmentsToPointer(segments);

  let resolvedDocKey: string | undefined;
  if (!filePart) {
    resolvedDocKey = currentDocKey;
  } else if (isHttpUrl(filePart)) {
    const url = new URL(filePart);
    url.hash = '';
    resolvedDocKey = findDocKey(docMap, url.href);
  } else if (isHttpUrl(currentDocKey)) {
    const url = new URL(filePart, currentDocKey);
    url.hash = '';
    resolvedDocKey = findDocKey(docMap, url.href);
  } else {
    const baseDir = currentDocKey.endsWith('/')
      ? currentDocKey
      : path.dirname(currentDocKey);
    const resolvedPath = path.resolve(baseDir, filePart).replace(/\\/g, '/');
    resolvedDocKey = findDocKey(docMap, resolvedPath);
  }

  if (!resolvedDocKey) {
    return undefined;
  }

  return {
    docKey: resolvedDocKey,
    segments,
    pointer,
    key: `${resolvedDocKey}${pointer}`,
  };
}

function getV3ExcludedSlot(bundledSegments: string[]): ExcludedSlotInfo | null {
  const len = bundledSegments.length;
  if (len === 3) {
    const [s0, , s2] = bundledSegments;
    if (s0 === 'channels' && s2 === 'servers') {
      return { slotKind: 'server', isArray: true, underComponents: false, isReply: false };
    }
    if (s0 === 'operations' && s2 === 'channel') {
      return { slotKind: 'channel', isArray: false, underComponents: false, isReply: false };
    }
    if (s0 === 'operations' && s2 === 'messages') {
      return { slotKind: 'message', isArray: true, underComponents: false, isReply: false };
    }
  } else if (len === 4) {
    const [s0, s1, s2, s3] = bundledSegments;
    if (s0 === 'operations' && s2 === 'reply' && s3 === 'channel') {
      return { slotKind: 'channel', isArray: false, underComponents: false, isReply: true };
    }
    if (s0 === 'operations' && s2 === 'reply' && s3 === 'messages') {
      return { slotKind: 'message', isArray: true, underComponents: false, isReply: true };
    }
    if (s0 === 'components' && s1 === 'channels' && s3 === 'servers') {
      return { slotKind: 'server', isArray: true, underComponents: true, isReply: false };
    }
    if (s0 === 'components' && s1 === 'operations' && s3 === 'channel') {
      return { slotKind: 'channel', isArray: false, underComponents: true, isReply: false };
    }
    if (s0 === 'components' && s1 === 'operations' && s3 === 'messages') {
      return { slotKind: 'message', isArray: true, underComponents: true, isReply: false };
    }
  } else if (len === 5) {
    const [s0, s1, , s3, s4] = bundledSegments;
    if (s0 === 'components' && s1 === 'operations' && s3 === 'reply' && s4 === 'channel') {
      return { slotKind: 'channel', isArray: false, underComponents: true, isReply: true };
    }
    if (s0 === 'components' && s1 === 'operations' && s3 === 'reply' && s4 === 'messages') {
      return { slotKind: 'message', isArray: true, underComponents: true, isReply: true };
    }
  }
  return null;
}

function recordMapping(
  targetToBundledPaths: Map<string, string[]>,
  targetKey: string,
  bundledPointer: string
): void {
  const existing = targetToBundledPaths.get(targetKey);
  if (!existing) {
    targetToBundledPaths.set(targetKey, [bundledPointer]);
  } else if (!existing.includes(bundledPointer)) {
    existing.push(bundledPointer);
  }
}

function collectExcludedSlotEntries(
  node: unknown,
  slotInfo: ExcludedSlotInfo,
  currentDocKey: string,
  rootDocKey: string,
  bundledSegments: string[],
  docMap: Record<string, unknown>,
  excludedSlots: ExcludedSlotRef[]
): void {
  const maybeRecordRef = (item: unknown, itemBundledSegments: string[]) => {
    if (!isRefObject(item)) {
      return;
    }
    const isExternal = !item.$ref.startsWith('#');
    if (currentDocKey === rootDocKey && !isExternal) {
      return;
    }
    const canonicalTarget = resolveCanonicalRef(currentDocKey, item.$ref, docMap);
    if (!canonicalTarget) {
      return;
    }
    excludedSlots.push({
      bundledSlotSegments: itemBundledSegments,
      slotKind: slotInfo.slotKind,
      underComponents: slotInfo.underComponents,
      isReply: slotInfo.isReply,
      sourceDocKey: currentDocKey,
      rawRef: item.$ref,
      canonicalTarget,
    });
  };

  if (slotInfo.isArray) {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        maybeRecordRef(node[i], [...bundledSegments, String(i)]);
      }
    }
  } else {
    maybeRecordRef(node, bundledSegments);
  }
}

/**
 * Walks the unresolved AsyncAPI v3 document graph before dereferencing to record:
 * 1. Where each source (file + JSON pointer) lands in the bundled document.
 * 2. Every excluded v3 Reference Object slot whose `$ref` came from an external
 *    file or points to an external file.
 */
export function collectV3ReferenceMappings(
  rawRootDoc: unknown,
  rootDocKey: string,
  docMap: Record<string, unknown>
): V3ReferenceAnalysis {
  const targetToBundledPaths = new Map<string, string[]>();
  const excludedSlots: ExcludedSlotRef[] = [];

  const walk = (
    node: unknown,
    currentDocKey: string,
    currentSourceSegments: string[],
    bundledSegments: string[],
    activeRefStack: Set<string>
  ): void => {
    const sourceKey = `${currentDocKey}${segmentsToPointer(currentSourceSegments)}`;
    recordMapping(targetToBundledPaths, sourceKey, segmentsToPointer(bundledSegments));

    const slotInfo = getV3ExcludedSlot(bundledSegments);
    if (slotInfo) {
      collectExcludedSlotEntries(
        node,
        slotInfo,
        currentDocKey,
        rootDocKey,
        bundledSegments,
        docMap,
        excludedSlots
      );
      return;
    }

    if (isRefObject(node)) {
      const target = resolveCanonicalRef(currentDocKey, node.$ref, docMap);
      if (!target || activeRefStack.has(target.key)) {
        return;
      }
      const lookup = getBySegments(docMap[target.docKey], target.segments);
      if (!lookup.found) {
        return;
      }
      activeRefStack.add(target.key);
      walk(lookup.value, target.docKey, target.segments, bundledSegments, activeRefStack);
      activeRefStack.delete(target.key);
      return;
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        walk(
          node[i],
          currentDocKey,
          [...currentSourceSegments, String(i)],
          [...bundledSegments, String(i)],
          activeRefStack
        );
      }
    } else if (isPlainObject(node)) {
      for (const [key, value] of Object.entries(node)) {
        walk(
          value,
          currentDocKey,
          [...currentSourceSegments, key],
          [...bundledSegments, key],
          activeRefStack
        );
      }
    }
  };

  walk(rawRootDoc, rootDocKey, [], [], new Set());

  return {
    rootDocKey,
    targetToBundledPaths,
    excludedSlots,
  };
}

function isPointerCompatibleWithSlot(
  pointer: string,
  slot: ExcludedSlotRef
): boolean {
  if (!pointer.startsWith('#/')) {
    return false;
  }
  if (slot.underComponents) {
    return true;
  }
  if (slot.slotKind === 'server') {
    return pointer.startsWith('#/servers/');
  }
  if (slot.slotKind === 'channel') {
    return slot.isReply
      ? pointer.startsWith('#/channels/') || pointer.startsWith('#/components/channels/')
      : pointer.startsWith('#/channels/');
  }
  // slot.slotKind === 'message'
  return slot.isReply
    ? pointer.startsWith('#/channels/') || pointer.startsWith('#/components/channels/')
    : pointer.startsWith('#/channels/');
}

function pickBestCompatiblePointer(
  candidates: string[] | undefined,
  slot: ExcludedSlotRef
): string | undefined {
  if (!candidates || candidates.length === 0) {
    return undefined;
  }
  const compatible = candidates.filter((ptr) =>
    isPointerCompatibleWithSlot(ptr, slot)
  );
  if (compatible.length === 0) {
    return undefined;
  }
  // Prefer top-level root locations (#/channels/..., #/servers/...) over #/components/...
  const rootMatch = compatible.find((ptr) => !ptr.startsWith('#/components/'));
  return rootMatch ?? compatible[0];
}

function findMappedPointer(
  slot: ExcludedSlotRef,
  targetToBundledPaths: Map<string, string[]>,
  docMap: Record<string, unknown>
): string | undefined {
  const visited = new Set<string>();
  let currentTarget: CanonicalTarget | undefined = slot.canonicalTarget;

  while (currentTarget && !visited.has(currentTarget.key)) {
    visited.add(currentTarget.key);
    const match = pickBestCompatiblePointer(
      targetToBundledPaths.get(currentTarget.key),
      slot
    );
    if (match) {
      return match;
    }

    const lookup = getBySegments(
      docMap[currentTarget.docKey],
      currentTarget.segments
    );
    if (lookup.found && isRefObject(lookup.value)) {
      currentTarget = resolveCanonicalRef(
        currentTarget.docKey,
        lookup.value.$ref,
        docMap
      );
    } else {
      break;
    }
  }

  return undefined;
}

function dereferenceSubtree(
  node: unknown,
  currentDocKey: string,
  currentSourceSegments: string[],
  bundledSegments: string[],
  docMap: Record<string, unknown>,
  targetToBundledPaths: Map<string, string[]>,
  excludedSlots: ExcludedSlotRef[],
  rootDocKey: string,
  options: BundlerOptions,
  activeRefPaths: Map<string, string>
): unknown {
  const sourceKey = `${currentDocKey}${segmentsToPointer(currentSourceSegments)}`;
  recordMapping(targetToBundledPaths, sourceKey, segmentsToPointer(bundledSegments));

  const slotInfo = getV3ExcludedSlot(bundledSegments);
  if (slotInfo) {
    collectExcludedSlotEntries(
      node,
      slotInfo,
      currentDocKey,
      rootDocKey,
      bundledSegments,
      docMap,
      excludedSlots
    );
    return structuredClone(node);
  }

  if (isRefObject(node)) {
    const target = resolveCanonicalRef(currentDocKey, node.$ref, docMap);
    if (!target) {
      return structuredClone(node);
    }
    const activePointer = activeRefPaths.get(target.key);
    if (activePointer) {
      return { ...structuredClone(node), $ref: activePointer };
    }
    const lookup = getBySegments(docMap[target.docKey], target.segments);
    if (!lookup.found) {
      return structuredClone(node);
    }
    activeRefPaths.set(target.key, segmentsToPointer(bundledSegments));
    const resolved = dereferenceSubtree(
      lookup.value,
      target.docKey,
      target.segments,
      bundledSegments,
      docMap,
      targetToBundledPaths,
      excludedSlots,
      rootDocKey,
      options,
      activeRefPaths
    );
    activeRefPaths.delete(target.key);
    if (options.xOrigin === true && isPlainObject(resolved)) {
      resolved['x-origin'] = node.$ref;
    }
    return resolved;
  }

  if (Array.isArray(node)) {
    return node.map((item, idx) =>
      dereferenceSubtree(
        item,
        currentDocKey,
        [...currentSourceSegments, String(idx)],
        [...bundledSegments, String(idx)],
        docMap,
        targetToBundledPaths,
        excludedSlots,
        rootDocKey,
        options,
        activeRefPaths
      )
    );
  }

  if (isPlainObject(node)) {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) {
      out[key] = dereferenceSubtree(
        value,
        currentDocKey,
        [...currentSourceSegments, key],
        [...bundledSegments, key],
        docMap,
        targetToBundledPaths,
        excludedSlots,
        rootDocKey,
        options,
        activeRefPaths
      );
    }
    return out;
  }

  return node;
}

function getOrCreateContainer(
  doc: Record<string, unknown>,
  containerSegments: string[]
): Record<string, unknown> {
  let current = doc;
  for (const seg of containerSegments) {
    if (!isPlainObject(current[seg])) {
      current[seg] = {};
    }
    current = current[seg] as Record<string, unknown>;
  }
  return current;
}

function pickUniqueKey(
  container: Record<string, unknown>,
  preferredKey: string
): string {
  const base = preferredKey || 'ref';
  if (!Object.prototype.hasOwnProperty.call(container, base)) {
    return base;
  }
  let suffix = 1;
  while (Object.prototype.hasOwnProperty.call(container, `${base}_${suffix}`)) {
    suffix++;
  }
  return `${base}_${suffix}`;
}

function getHoistContainerSegments(slot: ExcludedSlotRef): string[] {
  if (slot.slotKind === 'server') {
    return slot.underComponents ? ['components', 'servers'] : ['servers'];
  }
  if (slot.slotKind === 'channel') {
    return slot.underComponents ? ['components', 'channels'] : ['channels'];
  }
  return ['components', 'messages'];
}

function setRefAtSegments(
  doc: Record<string, unknown>,
  segments: string[],
  newRef: string
): void {
  if (segments.length === 0) {
    return;
  }
  const parentLookup = getBySegments(doc, segments.slice(0, -1));
  if (!parentLookup.found) {
    return;
  }
  const parent = parentLookup.value;
  const lastSeg = segments[segments.length - 1];

  if (Array.isArray(parent)) {
    const idx = Number(lastSeg);
    if (Number.isInteger(idx)) {
      const current = parent[idx];
      if (isRefObject(current)) {
        parent[idx] = { ...current, $ref: newRef };
      }
    }
  } else if (isPlainObject(parent)) {
    const current = parent[lastSeg];
    if (isRefObject(current)) {
      parent[lastSeg] = { ...current, $ref: newRef };
    }
  }
}

const SLOT_PRIORITY: Record<SlotKind, number> = {
  channel: 0,
  server: 1,
  message: 2,
};

/**
 * Rewrites preserved AsyncAPI v3 reference slots (operation channels/messages,
 * reply channels/messages, channel servers) to local bundled pointers, hoisting
 * any unreferenced external targets into the bundled document when necessary.
 */
export function rewriteAndHoistV3Refs(
  dereferencedDoc: AsyncAPIObject,
  analysis: V3ReferenceAnalysis,
  docMap: Record<string, unknown>,
  options: BundlerOptions
): void {
  if (analysis.excludedSlots.length === 0) {
    return;
  }

  const queue: ExcludedSlotRef[] = [...analysis.excludedSlots].sort(
    (a, b) => SLOT_PRIORITY[a.slotKind] - SLOT_PRIORITY[b.slotKind]
  );

  for (let i = 0; i < queue.length; i++) {
    const slot = queue[i];
    const mappedPointer = findMappedPointer(
      slot,
      analysis.targetToBundledPaths,
      docMap
    );

    if (mappedPointer) {
      setRefAtSegments(
        dereferencedDoc as unknown as Record<string, unknown>,
        slot.bundledSlotSegments,
        mappedPointer
      );
      continue;
    }

    const targetLookup = getBySegments(
      docMap[slot.canonicalTarget.docKey],
      slot.canonicalTarget.segments
    );
    if (!targetLookup.found) {
      continue;
    }

    const containerSegments = getHoistContainerSegments(slot);
    const container = getOrCreateContainer(
      dereferencedDoc as unknown as Record<string, unknown>,
      containerSegments
    );
    const lastSegment =
      slot.canonicalTarget.segments[slot.canonicalTarget.segments.length - 1];
    const preferredKey =
      lastSegment ||
      path.basename(
        slot.canonicalTarget.docKey,
        path.extname(slot.canonicalTarget.docKey)
      ) ||
      'ref';
    const hoistedKey = pickUniqueKey(container, preferredKey);
    const hoistedSegments = [...containerSegments, hoistedKey];

    const hoistedPointer = segmentsToPointer(hoistedSegments);
    const hoistedValue = dereferenceSubtree(
      targetLookup.value,
      slot.canonicalTarget.docKey,
      slot.canonicalTarget.segments,
      hoistedSegments,
      docMap,
      analysis.targetToBundledPaths,
      queue,
      analysis.rootDocKey,
      options,
      new Map([[slot.canonicalTarget.key, hoistedPointer]])
    );
    if (options.xOrigin === true && isPlainObject(hoistedValue)) {
      hoistedValue['x-origin'] = slot.rawRef;
    }

    container[hoistedKey] = hoistedValue;
    setRefAtSegments(
      dereferencedDoc as unknown as Record<string, unknown>,
      slot.bundledSlotSegments,
      hoistedPointer
    );
  }
}
