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
const debug = Debug('reporter:moveDuplicatesToComponents')

const reserveUniqueTarget = (
  groupType: string,
  baseName: string,
  existingComponentPaths: Set<string>,
  usedTargets: Set<string>
): string => {
  let suffix = 1
  while (true) {
    const candidateName = suffix === 1 ? baseName : `${baseName}_${suffix}`
    const candidatePath = formatPath(['components', groupType, candidateName])
    if (!existingComponentPaths.has(candidatePath) && !usedTargets.has(candidatePath)) {
      usedTargets.add(candidatePath)
      return candidatePath
    }
    suffix++
  }
}

/**
 *
 * @param optimizableComponentGroup all AsyncAPI Specification-valid components that you want to analyze for duplicates.
 * @returns A list of optimization report elements.
 */
const findDuplicateComponents = (
  optimizableComponentGroup: OptimizableComponentGroup
): ReportElement[] => {
  const allComponents = optimizableComponentGroup.components
  const insideComponentsSection = allComponents.filter(isInComponents)
  const outsideComponentsSection = getOutsideComponents(allComponents, insideComponentsSection)
  const existingComponentPaths = new Set(insideComponentsSection.map((item) => item.path))
  const usedTargets = new Set<string>()
  const handledPaths = new Set<string>()

  const resultElements: ReportElement[] = []

  for (const [index, component] of outsideComponentsSection.entries()) {
    if (
      handledPaths.has(component.path) ||
      (!component.component?.['x-origin'] && isArrayIndexPath(component.path))
    ) {
      continue
    }
    let assignedTarget: string | undefined
    for (const compareComponent of outsideComponentsSection.slice(index + 1)) {
      if (
        handledPaths.has(compareComponent.path) ||
        (!compareComponent.component?.['x-origin'] && isArrayIndexPath(compareComponent.path))
      ) {
        continue
      }
      if (!isEqual(component.component, compareComponent.component, false)) {
        continue
      }
      if (!assignedTarget) {
        const componentName = getComponentName(component)
        assignedTarget = reserveUniqueTarget(
          optimizableComponentGroup.type,
          componentName,
          existingComponentPaths,
          usedTargets
        )
        resultElements.push({
          path: component.path,
          action: Action.Move,
          target: assignedTarget,
        })
        handledPaths.add(component.path)
      }
      resultElements.push({
        path: compareComponent.path,
        action: Action.Reuse,
        target: assignedTarget,
      })
      handledPaths.add(compareComponent.path)
    }
  }
  debug(
    'duplicte %s: %O',
    optimizableComponentGroup.type,
    resultElements.map((element) => element.path)
  )
  return resultElements
}

export const moveDuplicatesToComponents: Reporter = (optimizableComponentsGroup) => {
  return createReport(
    findDuplicateComponents,
    optimizableComponentsGroup,
    'moveDuplicatesToComponents'
  )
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
