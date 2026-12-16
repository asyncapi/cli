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

const isSkippableOutsideComponent = (
  component: OptimizableComponent,
  handledPaths: Set<string>
): boolean => {
  return (
    handledPaths.has(component.path) ||
    (!component.component?.['x-origin'] && isArrayIndexPath(component.path))
  )
}

const collectDuplicateGroup = (
  component: OptimizableComponent,
  candidates: OptimizableComponent[],
  groupType: string,
  existingComponentPaths: Set<string>,
  usedTargets: Set<string>,
  handledPaths: Set<string>,
  resultElements: ReportElement[]
): void => {
  let assignedTarget: string | undefined
  for (const compareComponent of candidates) {
    if (
      isSkippableOutsideComponent(compareComponent, handledPaths) ||
      !isEqual(component.component, compareComponent.component, false)
    ) {
      continue
    }
    if (!assignedTarget) {
      const componentName = getComponentName(component)
      assignedTarget = reserveUniqueTarget(
        groupType,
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
    if (isSkippableOutsideComponent(component, handledPaths)) {
      continue
    }
    collectDuplicateGroup(
      component,
      outsideComponentsSection.slice(index + 1),
      optimizableComponentGroup.type,
      existingComponentPaths,
      usedTargets,
      handledPaths,
      resultElements
    )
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
