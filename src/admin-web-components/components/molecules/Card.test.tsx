import React from 'react'
import { render, screen } from '@testing-library/react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './Card'
import { Alert, AlertDescription, AlertTitle } from '../atoms/Alert'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../atoms/Sheet'
import { Toast, ToastClose, ToastProvider, ToastTitle, ToastViewport } from './toast/Toast'

// Row 308 "Done when": flat cards, alerts, sheets and toasts carry the new design foundation look.
describe('Card, Alert, Sheet and Toast design foundation (row 308)', () => {
  it('Card is flat (no shadow-sm), uses rounded-xl, and CardTitle is text-base font-semibold', () => {
    render(
      <Card data-testid="card">
        <CardHeader data-testid="card-header">
          <CardTitle>Order summary</CardTitle>
          <CardDescription>Details</CardDescription>
        </CardHeader>
        <CardContent>Body</CardContent>
      </Card>
    )

    const card = screen.getByTestId('card')
    expect(card).toHaveClass('rounded-xl', 'border', 'bg-card', 'text-card-foreground')
    expect(card).not.toHaveClass('shadow-sm')
    expect(card).not.toHaveClass('rounded-lg')
    expect(screen.getByTestId('card-header')).toHaveClass('space-y-2')

    const title = screen.getByRole('heading', { name: 'Order summary' })
    expect(title).toHaveClass('text-base', 'font-semibold')
    expect(title).not.toHaveClass('text-2xl')
  })

  it('Alert uses bg-card with muted description by default, destructive description in destructive, and ink in soft tones', () => {
    render(
      <div>
        <Alert data-testid="alert-default">
          <AlertTitle>Notice</AlertTitle>
          <AlertDescription>Plain notice text</AlertDescription>
        </Alert>
        <Alert variant="destructive" data-testid="alert-destructive">
          <AlertTitle>Problem</AlertTitle>
          <AlertDescription>Something failed</AlertDescription>
        </Alert>
        <Alert variant="success" data-testid="alert-success">
          <AlertTitle>Done</AlertTitle>
          <AlertDescription>Saved</AlertDescription>
        </Alert>
      </div>
    )

    expect(screen.getByTestId('alert-default')).toHaveClass('bg-card', 'text-card-foreground')
    const plainDesc = screen.getByText('Plain notice text')
    expect(plainDesc).toHaveAttribute('data-slot', 'alert-description')
    expect(plainDesc).toHaveClass('text-muted-foreground')

    expect(screen.getByTestId('alert-destructive')).toHaveClass(
      'text-destructive',
      '[&_[data-slot=alert-description]]:text-destructive'
    )
    expect(screen.getByTestId('alert-success')).toHaveClass(
      'bg-success-soft',
      '[&_[data-slot=alert-description]]:text-foreground'
    )
  })

  it('Sheet uses bg-overlay and text-base SheetTitle', () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Filter the list.</SheetDescription>
        </SheetContent>
      </Sheet>
    )

    expect(document.querySelector('[data-state="open"].bg-overlay')).toBeInTheDocument()
    const title = screen.getByRole('heading', { name: 'Filters' })
    expect(title).toHaveClass('text-base', 'font-semibold')
    expect(title).not.toHaveClass('text-lg')
  })

  it('Toast uses z-toast viewport, rounded-lg p-4 bg-popover default, and semantic destructive-foreground close token', () => {
    render(
      <ToastProvider>
        <Toast open data-testid="toast-default">
          <ToastTitle>Saved</ToastTitle>
          <ToastClose data-testid="toast-close" />
        </Toast>
        <ToastViewport data-testid="toast-viewport" />
      </ToastProvider>
    )

    expect(screen.getByTestId('toast-viewport')).toHaveClass('z-toast')
    expect(screen.getByTestId('toast-viewport')).not.toHaveClass('z-[100]')

    const toastEl = screen.getByTestId('toast-default')
    expect(toastEl).toHaveClass('rounded-lg', 'p-4', 'bg-popover', 'text-popover-foreground')

    const closeBtn = screen.getByTestId('toast-close')
    expect(closeBtn).toHaveClass('group-[.destructive]:text-destructive-foreground')
    expect(closeBtn).not.toHaveClass('group-[.destructive]:text-red-300')
  })
})
