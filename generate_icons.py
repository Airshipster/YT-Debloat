import os
import struct
import zlib
import math

def make_chunk(tag, data):
    length = len(data)
    chunk = struct.pack('>I', length) + tag + data
    crc = zlib.crc32(tag + data) & 0xffffffff
    chunk += struct.pack('>I', crc)
    return chunk

def write_png(filename, width, height, pixels):
    # Signature
    png = bytearray([137, 80, 78, 71, 13, 10, 26, 10])
    
    # IHDR chunk
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png += make_chunk(b'IHDR', ihdr_data)
    
    # IDAT chunk
    raw_data = bytearray()
    for y in range(height):
        raw_data.append(0)  # Filter type 0
        for x in range(width):
            r, g, b, a = pixels[y * width + x]
            raw_data.extend([r, g, b, a])
            
    idat_data = zlib.compress(raw_data, level=9)
    png += make_chunk(b'IDAT', idat_data)
    
    # IEND chunk
    png += make_chunk(b'IEND', b'')
    
    # Ensure directory exists
    os.makedirs(os.path.dirname(filename), exist_ok=True)
    
    with open(filename, 'wb') as f:
        f.write(png)

# Returns (r, g, b, a) for a normalized coordinate (dx, dy)
# dx, dy range from -1.0 to 1.0
def get_pixel_color(dx, dy):
    # 1. Check if inside shield outline
    # Top curved edge
    if dy < -0.75 + 0.12 * (dx * dx):
        return (0, 0, 0, 0)
    
    # Bottom curved tip
    if dy > 0.85 - 0.85 * (dx * dx):
        return (0, 0, 0, 0)
    
    # Sides
    width_limit = 0.8
    if dy < 0:
        # Taper slightly at the top
        width_limit = 0.8 - 0.05 * (dy + 0.75)
    else:
        # Taper more heavily towards the bottom
        width_limit = 0.8 * (1.0 - 0.85 * (dy * dy))
        
    if abs(dx) > width_limit:
        return (0, 0, 0, 0)
    
    # 2. Check if it's the border or inner fill
    # We define border thickness in normalized coords
    border_thickness = 0.08
    
    # Draw Inner Play Button (Triangle)
    # Triangle vertices: (-0.15, -0.25) to (0.3, 0.0) to (-0.15, 0.25)
    # Align slightly to the right (dx offset 0.05) to visually balance it
    tx = dx - 0.04
    ty = dy
    
    is_play_button = False
    if tx >= -0.15 and tx <= 0.25:
        # Check slopes
        # Top edge line: ty = -0.625 * tx + 0.15625
        # Bottom edge line: ty = 0.625 * tx - 0.15625
        # Slope from (-0.15, -0.25) to (0.25, 0): (0 - (-0.25)) / (0.25 - (-0.15)) = 0.25 / 0.4 = 0.625
        limit_y = 0.25 * (1.0 - (tx + 0.15) / 0.40)
        if abs(ty) <= limit_y:
            is_play_button = True

    if is_play_button:
        # Pure white for play button, with a tiny shadow
        return (255, 255, 255, 255)
        
    # Check if we are in the border area
    is_border = False
    
    # Approximate border if we are close to any boundary
    # Top boundary distance
    dist_top = abs(dy - (-0.75 + 0.12 * (dx * dx)))
    # Bottom boundary distance
    dist_bottom = abs(dy - (0.85 - 0.85 * (dx * dx)))
    # Side boundary distance
    dist_side = abs(abs(dx) - width_limit)
    
    min_dist = min(dist_top, dist_bottom, dist_side)
    if min_dist < border_thickness:
        is_border = True

    if is_border:
        # Neon red / crimson gradient border
        # Blend from bright crimson (#ff0055) at top to red (#cc0033) at bottom
        factor = (dy + 1.0) / 2.0  # 0 to 1
        r = int(255 - 51 * factor)
        g = 0
        b = int(85 - 34 * factor)
        return (r, g, b, 255)
    else:
        # Inner shield gradient (Dark Obsidian with a touch of deep red)
        # Gradient from top-left to bottom-right
        factor = (dx + dy + 2.0) / 4.0  # 0 to 1
        r = int(15 + 20 * factor)
        g = int(20 + 5 * factor)
        b = int(30 + 10 * factor)
        return (r, g, b, 255)

def generate_icon(filename, size):
    pixels = []
    # Supersampling factor for anti-aliasing (4x4)
    ss = 4
    
    for y in range(size):
        for x in range(size):
            # Sample subpixels and average
            r_sum, g_sum, b_sum, a_sum = 0, 0, 0, 0
            
            for sy in range(ss):
                for sx in range(ss):
                    # subpixel coordinate normalized between -1.0 and 1.0
                    spx = x + (sx + 0.5) / ss
                    spy = y + (sy + 0.5) / ss
                    
                    dx = (spx - size / 2.0) / (size / 2.0)
                    dy = (spy - size / 2.0) / (size / 2.0)
                    
                    r, g, b, a = get_pixel_color(dx, dy)
                    
                    # Accumulate premultiplied alpha colors
                    r_sum += r * (a / 255.0)
                    g_sum += g * (a / 255.0)
                    b_sum += b * (a / 255.0)
                    a_sum += a
                    
            # Compute average
            total_samples = ss * ss
            avg_a = a_sum / total_samples
            
            if avg_a > 0:
                avg_r = (r_sum / total_samples) / (avg_a / 255.0)
                avg_g = (g_sum / total_samples) / (avg_a / 255.0)
                avg_b = (b_sum / total_samples) / (avg_a / 255.0)
                
                pixels.append((
                    min(255, max(0, int(avg_r))),
                    min(255, max(0, int(avg_g))),
                    min(255, max(0, int(avg_b))),
                    min(255, max(0, int(avg_a)))
                ))
            else:
                pixels.append((0, 0, 0, 0))
                
    write_png(filename, size, size, pixels)
    print(f"Generated {filename} ({size}x{size})")

if __name__ == '__main__':
    generate_icon('icons/icon16.png', 16)
    generate_icon('icons/icon48.png', 48)
    generate_icon('icons/icon128.png', 128)
