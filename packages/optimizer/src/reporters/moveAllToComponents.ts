import { Action } from '../Optimizer'
import {
  createReport,
  formatPath,
  getComponentName,
  isArrayIndexPath,
  isEqual,
  isInComponents,
} from '../utils'
import { OptimizableComponent, OptimizableComponentGroup, ReportElement, Reporter } from 'types'
import Debug from 'debug'
const debug = Debug('reporter:moveAllToComponents')

const resolveUniqueTarget = (
  groupType: string,
  baseName: string,
  componentValue: unknown,
  existingComponentPaths: Set<string>,
  assignedTargets: Map<string, unknown>
): string => {
  let suffix = 1
  while (true) {
    const candidateName = suffix === 1 ? baseName : `${baseName}_${suffix}`
    const candidatePath = formatPath(['components', groupType, candidateName])
    if (existingComponentPaths.has(candidatePath)) {
      suffix++
      continue
    }
    if (!assignedTargets.has(candidatePath)) {
      assignedTargets.set(candidatePath, componentValue)
      return candidatePath
    }
    if (isEqual(assignedTargets.get(candidatePath), componentValue, true)) {
      return candidatePath
    }
    suffix++
  }
}

/**
 *
 * @param optimizableComponentGroup all AsyncAPI Specification-valid components.
 * @returns A list of optimization report elements.
 */
const findAllComponents = (
  optimizableComponentGroup: OptimizableComponentGroup
): ReportElement[] => {
  const allComponents = optimizableComponentGroup.components
  const insideComponentsSection = allComponents.filter(isInComponents)
  const outsideComponentsSection = getOutsideComponents(allComponents, insideComponentsSection)
  const existingComponentPaths = new Set(insideComponentsSection.map((item) => item.path))
  const assignedTargets = new Map<string, unknown>()

  const resultElements: ReportElement[] = []

  for (const component of outsideComponentsSection.values()) {
    const alreadyReported = resultElements.some(
      (reportElement) => component.path === reportElement.path
    )
    if (alreadyReported) {
      continue
    }
    if (!component.component?.['x-origin'] && isArrayIndexPath(component.path)) {
      continue
    }
    const componentName = getComponentName(component)
    const target = resolveUniqueTarget(
      optimizableComponentGroup.type,
      componentName,
      component.component,
      existingComponentPaths,
      assignedTargets
    )
    resultElements.push({
      path: component.path,
      action: Action.Move,
      target,
    })
  }
  debug(
    'all %s: %O',
    optimizableComponentGroup.type,
    resultElements.map((element) => element.path)
  )
  return resultElements
}

export const moveAllToComponents: Reporter = (optimizableComponentsGroup) => {
  return createReport(findAllComponents, optimizableComponentsGroup, 'moveAllToComponents')
}

function getOutsideComponents(
  allComponents: OptimizableComponent[],
  insideComponentsSection: OptimizableComponent[]
) {
  return allComponents.filter(
    (component) =>
      !isInComponents(component) &&
      insideComponentsSection.filter((inCSC) => isEqual(component.component, inCSC.component, true))
        .length === 0
  )
}
