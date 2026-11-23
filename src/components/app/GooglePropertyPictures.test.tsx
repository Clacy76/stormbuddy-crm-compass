import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GooglePropertyPictures } from "./GooglePropertyPictures";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/google-maps-loader", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/google-maps-loader")>();
  return { ...actual, loadRoofGoogleMaps: mocks.load, subscribeToGoogleMapAuthFailure: vi.fn(() => () => {}) };
});

class FakeMap {
  static instances: FakeMap[] = [];
  listeners = new Map<string, Array<() => void>>();
  constructor(public element: HTMLElement, public options: Record<string, unknown>) {
    FakeMap.instances.push(this);
  }
  addListener(name: string, callback: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]);
    return { remove: vi.fn() };
  }
  emit(name: string) {
    for (const callback of this.listeners.get(name) ?? []) callback();
  }
}

const maps = { Map: FakeMap, event: { trigger: vi.fn(), clearInstanceListeners: vi.fn() } };
const props = { lat: 32.9390085, lng: -96.4337735, address: "Fictional test property", imageryDate: "2025-01-01" };

describe("GooglePropertyPictures", () => {
  beforeEach(() => {
    FakeMap.instances = [];
    mocks.load.mockReset();
    maps.event.trigger.mockReset();
    maps.event.clearInstanceListeners.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("creates a property-centered satellite map and marks it ready only after real tiles load", async () => {
    mocks.load.mockResolvedValue({ maps });
    render(<GooglePropertyPictures {...props} />);
    await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
    const map = FakeMap.instances[0]!;
    expect(map.options).toMatchObject({ center: { lat: props.lat, lng: props.lng }, zoom: 20, mapTypeId: "satellite", clickableIcons: false });
    expect(screen.getByRole("status")).toHaveTextContent("Loading Google satellite imagery");
    act(() => map.emit("tilesloaded"));
    expect(screen.getByText(/use Google's \+\/−, wheel, drag/)).toBeInTheDocument();
    expect(screen.getByTestId("google-satellite-map")).toBe(map.element);
  });

  it("offers a working retry after a recoverable provider loading failure", async () => {
    mocks.load.mockRejectedValueOnce(new Error("Google Maps could not be reached. Check your connection and retry.")).mockResolvedValueOnce({ maps });
    render(<GooglePropertyPictures {...props} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Google could not provide the satellite map");
    fireEvent.click(screen.getByRole("button", { name: "Retry imagery" }));
    await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
    expect(mocks.load).toHaveBeenCalledTimes(2);
    act(() => FakeMap.instances[0]!.emit("tilesloaded"));
    expect(screen.getByText(/use Google's \+\/−, wheel, drag/)).toBeInTheDocument();
  });

  it("distinguishes missing tiles from loader rejection and retries at a wider zoom", async () => {
    vi.useFakeTimers();
    mocks.load.mockResolvedValue({ maps });
    render(<GooglePropertyPictures {...props} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(FakeMap.instances).toHaveLength(1);
    act(() => vi.advanceTimersByTime(20_001));
    expect(screen.getByRole("alert")).toHaveTextContent("No satellite tiles arrived");
    expect(screen.getByRole("alert")).toHaveTextContent("separate from a key/authorization rejection");
    fireEvent.click(screen.getByRole("button", { name: "Try wider view · zoom 18" }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(FakeMap.instances).toHaveLength(2);
    expect(FakeMap.instances[1]!.options).toMatchObject({ center: { lat: props.lat, lng: props.lng }, zoom: 18, mapTypeId: "satellite" });
  });
});
