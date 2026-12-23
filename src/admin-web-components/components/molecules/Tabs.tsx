'use client'

import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import type { TabsProps } from '@radix-ui/react-tabs'
import { cn } from '../../../ui-shared-utils'
import { Separator } from '../atoms/Separator'

// `panels`: what stands under the tabs' line, one TabsContent per tab, for tabs that own what they show.
const Tabs = ({ children, panels, ...props }: TabsProps & { panels?: React.ReactNode }) => (
  <TabsPrimitive.Root {...props}>
    {children}
    <Separator />
    {panels}
  </TabsPrimitive.Root>
)

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => <TabsPrimitive.List ref={ref} className={cn(className)} {...props} />)
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    style={{ minBlockSize: 36 }}
    className={cn(
      // The design's line tabs. `after:` draws an extra box inside the tab: the ink line under the open one.
      'relative m-0 inline-flex min-w-fit items-center justify-center whitespace-nowrap rounded-md border border-transparent px-[10px] py-0 text-sm font-medium text-muted-foreground transition first:-ml-[11px] hover:text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground after:absolute after:-bottom-0.5 after:left-[10px] after:hidden after:h-0.5 after:w-[calc(100%-20px)] after:bg-foreground after:content-empty data-[state=active]:after:block',
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

// What stands under one tab. Radix ties it to its tab for a screen reader.
const TabsContent = TabsPrimitive.Content

export { Tabs, TabsList, TabsTrigger, TabsContent }
