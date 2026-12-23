import { Component, type ReactNode } from 'react'

/** Catches a crash in whatever is inside it and shows something useful in its place */
export class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { broke: boolean }> {
  state = { broke: false }

  static getDerivedStateFromError() {
    return { broke: true }
  }

  render() {
    return this.state.broke ? this.props.fallback : this.props.children
  }
}
